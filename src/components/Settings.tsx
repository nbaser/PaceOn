import { useState, type CSSProperties, type FormEvent } from 'react';
import type { Athlete, AthleteEntry, AthleteValues, Day, Sex } from '../types';
import { C, Panel, buttonStyle, errorText, fmtDate, inputStyle, labelStyle, primaryButtonStyle } from './ui';
import { SEXES, athleteAt, withHistory } from '../config/athlete';
import { ageOn, type LatestValue } from '../metrics/body';
import { estimateThresholdHr } from '../metrics/heartrate';
import { localDay } from '../metrics/utils';

type Field = Exclude<keyof AthleteValues, 'weightKg'>;

const FIELDS: [Field, string][] = [
  ['ftp', 'FTP (Watt)'],
  ['maxHr', 'Max-HF (bpm)'],
  ['restHr', 'Ruhe-HF (bpm)'],
  ['thresholdHr', 'Schwellen-HF (bpm)'],
];
const smallButton: CSSProperties = { ...buttonStyle, padding: '6px 11px', fontSize: 12.5 };
const START = 'Von Anfang an';

const summary = (e: AthleteEntry) =>
  [`FTP ${e.ftp} W`, `Max-HF ${e.maxHr}`, `Ruhe-HF ${e.restHr}`, `Schwelle ${e.thresholdHr ?? `${estimateThresholdHr(e.maxHr)} (geschätzt)`}`]
    .join(' · ');

interface ProfileFormProps {
  athlete: Athlete;
  weight: LatestValue | null;
  today: Day;
  onSave: (profile: Pick<Athlete, 'birthDate' | 'sex'>, newWeight: { date: Day; kg: number } | null) => Promise<void>;
}

/** Geburtsdatum, Geschlecht und Gewicht. Das Gewicht ist die neueste Messung aus den Körperwerten. */
function ProfileForm({ athlete, weight, today, onSave }: ProfileFormProps) {
  const [draft, setDraft] = useState<{ birthDate?: string; sex?: Sex | ''; weight?: string; weightDate?: Day }>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const currentWeight = weight?.value ?? athlete.weightKg;
  const birthDate = draft.birthDate ?? athlete.birthDate ?? '';
  const sex = draft.sex ?? athlete.sex ?? '';
  const weightText = draft.weight ?? currentWeight?.toString() ?? '';
  const weightDate = draft.weightDate ?? today;
  const change = (patch: typeof draft) => {
    setDraft({ ...draft, ...patch });
    setMessage(null);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    // Ein selbst gewähltes Datum zählt als Eingabe, auch wenn das Gewicht gleich bleibt.
    const isNew = weightText !== '' && (Number(weightText) !== currentWeight || weightDate !== today);
    const newWeight = isNew ? { date: weightDate, kg: Number(weightText) } : null;
    try {
      await onSave({ birthDate: birthDate || null, sex: sex || null }, newWeight);
      setDraft({});
      setMessage({ ok: true, text: newWeight ? `Gespeichert. Gewicht eingetragen für den ${fmtDate(newWeight.date)}.` : 'Gespeichert.' });
    } catch (err) {
      setMessage({ ok: false, text: `Nicht gespeichert: ${errorText(err)}` });
    }
  };

  return (
    <Panel title="Über dich" note="Ein geändertes Gewicht landet mit dem gewählten Datum in deinen Körperwerten in der Übersicht. Für frühere Messungen stellst du das Datum zurück.">
      <form onSubmit={save}>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <label style={labelStyle} htmlFor="profile-birth">
              Geburtsdatum
            </label>
            <input id="profile-birth" type="date" min="1900-01-01" max={today} value={birthDate} onChange={(e) => change({ birthDate: e.target.value })} style={{ ...inputStyle, width: 160 }} />
            <div style={{ fontSize: 11.5, color: C.sub, marginTop: 5 }}>Alter: {athlete.birthDate ? `${ageOn(athlete.birthDate, today)} Jahre` : '–'}</div>
          </div>
          <div>
            <label style={labelStyle} htmlFor="profile-sex">
              Geschlecht
            </label>
            <select id="profile-sex" value={sex} onChange={(e) => change({ sex: e.target.value as Sex | '' })} style={{ ...inputStyle, width: 160 }}>
              <option value="">Keine Angabe</option>
              {SEXES.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle} htmlFor="profile-weight">
              Gewicht (kg)
            </label>
            <input id="profile-weight" type="number" inputMode="decimal" step="any" min={20} max={400} value={weightText} onChange={(e) => change({ weight: e.target.value })} style={{ ...inputStyle, width: 110 }} />
            {weight && <div style={{ fontSize: 11.5, color: C.sub, marginTop: 5 }}>neuestes vom {fmtDate(weight.date)}</div>}
          </div>
          <div>
            <label style={labelStyle} htmlFor="profile-weight-date">
              Gewogen am
            </label>
            <input id="profile-weight-date" type="date" required max={today} value={weightDate} onChange={(e) => change({ weightDate: e.target.value })} style={{ ...inputStyle, width: 160 }} />
          </div>
        </div>
        <button type="submit" style={primaryButtonStyle}>
          Speichern
        </button>
        <div role="status" style={{ marginTop: message ? 12 : 0, fontSize: 13, color: message?.ok ? C.good : C.warn }}>
          {message?.text}
        </div>
      </form>
    </Panel>
  );
}

interface EntryFormProps {
  entry: AthleteEntry;
  takenDates: (Day | null)[];
  onSave: (entry: AthleteEntry) => void;
  onCancel: () => void;
}

function EntryForm({ entry, takenDates, onSave, onCancel }: EntryFormProps) {
  const [values, setValues] = useState<Record<Field, string>>({
    ftp: `${entry.ftp}`,
    maxHr: `${entry.maxHr}`,
    restHr: `${entry.restHr}`,
    thresholdHr: `${entry.thresholdHr ?? ''}`,
  });
  const [validFrom, setValidFrom] = useState(entry.validFrom);
  const [error, setError] = useState<string | null>(null);

  const save = (event: FormEvent) => {
    event.preventDefault();
    for (const [key, label] of FIELDS) {
      const isEmpty = values[key] === '';
      if (isEmpty ? key !== 'thresholdHr' : !(Number(values[key]) > 0)) {
        setError(`Nicht gespeichert: „${label}“ braucht einen Wert über 0.`);
        return;
      }
    }
    const next: AthleteEntry = {
      ...entry,
      validFrom,
      ftp: Number(values.ftp),
      maxHr: Number(values.maxHr),
      restHr: Number(values.restHr),
      thresholdHr: values.thresholdHr === '' ? null : Number(values.thresholdHr),
    };
    const threshold = next.thresholdHr ?? estimateThresholdHr(next.maxHr);
    if (!(threshold > next.restHr && threshold < next.maxHr)) {
      setError(`Nicht gespeichert: Die Schwellen-HF muss zwischen Ruhe-HF (${next.restHr}) und Max-HF (${next.maxHr}) liegen.`);
      return;
    }
    if (validFrom === '') {
      setError('Nicht gespeichert: Wähle ein Datum, ab dem die Werte gelten.');
      return;
    }
    if (takenDates.includes(validFrom)) {
      setError(`Nicht gespeichert: Für den ${fmtDate(validFrom)} gibt es schon einen Eintrag. Bearbeite diesen.`);
      return;
    }
    onSave(next);
  };

  return (
    <form onSubmit={save} noValidate style={{ padding: '14px 0 4px' }}>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <label style={labelStyle} htmlFor="valid-from">
            Gültig ab
          </label>
          {validFrom == null ? (
            <div style={{ fontSize: 14, padding: '9px 0' }}>{START}</div>
          ) : (
            <input id="valid-from" type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} style={{ ...inputStyle, width: 150, colorScheme: 'dark' }} />
          )}
        </div>
        {FIELDS.map(([key, label]) => (
          <div key={key}>
            <label style={labelStyle} htmlFor={`athlete-${key}`}>
              {label}
            </label>
            <input
              id={`athlete-${key}`}
              type="number"
              step={1}
              value={values[key]}
              placeholder={key === 'thresholdHr' ? `${estimateThresholdHr(Number(values.maxHr) || entry.maxHr)}` : undefined}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              style={{ ...inputStyle, width: 100 }}
            />
            {key === 'thresholdHr' && <div style={{ fontSize: 11.5, color: C.sub, marginTop: 5 }}>leer = 90 % der Max-HF</div>}
          </div>
        ))}
      </div>
      {error && (
        <div role="alert" style={{ color: C.warn, fontSize: 13, marginBottom: 12 }}>
          {error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="submit" style={primaryButtonStyle}>
          Speichern
        </button>
        <button type="button" onClick={onCancel} style={buttonStyle}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

/** FTP und Herzfrequenzwerte mit „gültig ab“-Datum. */
function DatedValues({ athlete, onChange }: { athlete: Athlete; onChange: (athlete: Athlete) => void }) {
  const { history } = athlete;
  const today = localDay(new Date());
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  const store = (next: AthleteEntry[]) => {
    onChange(withHistory(athlete, next));
    setEditing(null);
    setConfirming(null);
  };
  const others = (index: number) => history.filter((_, i) => i !== index);
  const form = (entry: AthleteEntry, index: number) => (
    <EntryForm
      entry={entry}
      takenDates={others(index).map((e) => e.validFrom)}
      onSave={(next) => store([...others(index), next])}
      onCancel={() => setEditing(null)}
    />
  );

  return (
    <Panel
      title="Leistungs- und Herzfrequenzwerte"
      note="Jede Einheit wird mit den Werten berechnet, die an ihrem Tag galten. Trage eine neue FTP als neuen Eintrag ein, dann behalten ältere Einheiten ihre Bewertung. War ein Wert schon immer falsch, bearbeite den Eintrag."
    >
      <ul style={{ listStyle: 'none', margin: '0 0 14px', padding: 0 }}>
        {history
          .map((entry, index) => (
            <li key={entry.validFrom ?? 'start'} style={{ borderTop: `1px solid ${C.grid}`, padding: '10px 0' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' }}>
                <div style={{ flex: '1 1 240px' }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{entry.validFrom ? `Ab ${fmtDate(entry.validFrom)}` : START}</div>
                  <div style={{ fontSize: 12.5, color: C.sub, marginTop: 3 }}>{summary(entry)}</div>
                </div>
                {confirming === index ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                    Eintrag löschen?
                    <button type="button" onClick={() => store(others(index))} style={{ ...smallButton, color: C.warn, borderColor: C.warn }}>
                      Löschen
                    </button>
                    <button type="button" autoFocus onClick={() => setConfirming(null)} style={smallButton}>
                      Abbrechen
                    </button>
                  </span>
                ) : (
                  editing == null && (
                    <span style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={() => setEditing(index)} style={smallButton}>
                        Bearbeiten
                      </button>
                      {history.length > 1 && (
                        <button type="button" onClick={() => setConfirming(index)} style={{ ...smallButton, color: C.sub }}>
                          Löschen
                        </button>
                      )}
                    </span>
                  )
                )}
              </div>
              {editing === index && form(entry, index)}
            </li>
          ))
          .reverse()}
      </ul>
      {editing === 'new' && form({ ...athleteAt(athlete, today), validFrom: today }, -1)}
      {editing == null && (
        <button type="button" onClick={() => setEditing('new')} style={primaryButtonStyle}>
          Neue Werte eintragen
        </button>
      )}
    </Panel>
  );
}

interface SettingsProps extends Omit<ProfileFormProps, 'onSave'> {
  onChange: (athlete: Athlete) => void;
  onSaveWeight: (date: Day, weightKg: number) => Promise<void>;
}

/** Athleten-Einstellungen: Angaben zur Person und datierte Leistungswerte. */
export default function Settings({ athlete, weight, today, onChange, onSaveWeight }: SettingsProps) {
  return (
    <>
      <ProfileForm
        athlete={athlete}
        weight={weight}
        today={today}
        onSave={async (profile, newWeight) => {
          if (newWeight) await onSaveWeight(newWeight.date, newWeight.kg);
          onChange({ ...athlete, ...profile });
        }}
      />
      <DatedValues key={JSON.stringify(athlete.history)} athlete={athlete} onChange={onChange} />
    </>
  );
}
