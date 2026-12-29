import { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './Student.module.css';

const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

const COLORS = [
  '#3b82f6','#8b5cf6','#ec4899','#f59e0b',
  '#10b981','#ef4444','#06b6d4','#84cc16',
];

const toMinutes = (t) => {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return h * 60 + m;
};

const fmt = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':');
  const hour = Number(h);
  return `${hour % 12 || 12}:${m}${hour < 12 ? 'am' : 'pm'}`;
};

const SEMESTERS = ['Spring', 'Summer', 'Fall']; // in calendar order
const termName  = (e) => `${e.semester} ${e.academic_year}`;
const termRank  = (e) => e.academic_year * 3 + SEMESTERS.indexOf(e.semester);

// The current term, or else the next one with classes, or else the last one
const defaultTerm = (sortedEntries) => {
  const now   = new Date();
  const month = now.getMonth(); // 0 is January
  const today = termRank({
    academic_year: now.getFullYear(),
    semester: month < 5 ? 'Spring' : month < 8 ? 'Summer' : 'Fall',
  });
  const entry = sortedEntries.find((e) => termRank(e) >= today) || sortedEntries.at(-1);
  return entry ? termName(entry) : null;
};

const GRID_PX = 56; // px per hour slot

export default function Timetable() {
  const [entries, setEntries]   = useState([]); // every term, oldest first
  const [term, setTerm]         = useState(null);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    api.get('/registrations/timetable')
      .then(({ data }) => {
        const sorted = [...data.timetable].sort((a, b) => termRank(a) - termRank(b));
        setEntries(sorted);
        setTerm(defaultTerm(sorted));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className={styles.empty}>Loading timetable…</p>;

  // Classes in different terms can share a time slot, so show one term at a time
  const terms       = [...new Set(entries.map(termName))];
  const termEntries = entries.filter((e) => termName(e) === term);

  // Build a map: day → list of {entry, schedule} for the grid
  const byDay = {};
  DAYS.forEach((d) => (byDay[d] = []));

  termEntries.forEach((entry, idx) => {
    (entry.schedules || []).forEach((s) => {
      if (byDay[s.day]) {
        byDay[s.day].push({ entry, s, color: COLORS[idx % COLORS.length] });
      }
    });
  });

  const slots = termEntries.flatMap((e) => e.schedules || []);

  // 7 AM to 8 PM, or longer when a class starts before that or ends after it
  const firstHour = Math.min(7,  ...slots.map((s) => Math.floor(toMinutes(s.start_time) / 60)));
  const lastHour  = Math.max(20, ...slots.map((s) => Math.ceil(toMinutes(s.end_time) / 60)));
  const hours     = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);

  return (
    <div>
      <h1 className={styles.pageTitle}>My Timetable</h1>

      {terms.length > 0 && (
        <div className={styles.tabs}>
          {terms.map((t) => (
            <button
              key={t}
              className={`${styles.tab} ${t === term ? styles.tabActive : ''}`}
              onClick={() => setTerm(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {entries.length === 0 ? (
        <p className={styles.empty}>No registered courses yet. Browse courses to register.</p>
      ) : slots.length === 0 ? (
        <p className={styles.empty}>Schedules not yet assigned for your courses.</p>
      ) : (
        <>
          {/* Legend */}
          <div className={styles.legend}>
            {termEntries.map((e, i) => (
              <span key={e.id} className={styles.legendItem}>
                <span
                  className={styles.legendDot}
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                {e.code} — {e.name}
                <span className={`${styles.badge} ${e.status === 'approved' ? styles.badgeApproved : styles.badgePending}`}>
                  {e.status}
                </span>
              </span>
            ))}
          </div>

          {/* Grid */}
          <div className={styles.gridWrapper}>
            {/* Time column */}
            <div className={styles.timeCol}>
              <div className={styles.timeColHeader} />
              {hours.map((h) => (
                <div key={h} className={styles.timeSlot}>
                  {h % 12 || 12}{h < 12 ? 'am' : 'pm'}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {DAYS.map((day) => (
              <div key={day} className={styles.dayCol}>
                <div className={styles.dayHeader}>{day.slice(0, 3)}</div>
                <div
                  className={styles.dayBody}
                  style={{ height: hours.length * GRID_PX }}
                >
                  {/* Hour grid lines */}
                  {hours.map((h) => (
                    <div
                      key={h}
                      className={styles.gridLine}
                      style={{ top: (h - firstHour) * GRID_PX }}
                    />
                  ))}

                  {byDay[day].map(({ entry, s, color }, idx) => {
                    const top    = (toMinutes(s.start_time) / 60 - firstHour) * GRID_PX;
                    const height = Math.max(
                      (toMinutes(s.end_time) - toMinutes(s.start_time)) / 60 * GRID_PX - 2,
                      20
                    );
                    return (
                      <div
                        key={idx}
                        className={styles.event}
                        style={{ top, height, background: color }}
                        title={`${entry.code} — ${entry.name}\n${fmt(s.start_time)}–${fmt(s.end_time)}${s.room ? '\n' + s.room : ''}`}
                      >
                        <span className={styles.eventCode}>{entry.code}</span>
                        <span className={styles.eventTime}>
                          {fmt(s.start_time)}–{fmt(s.end_time)}
                        </span>
                        {s.room && <span className={styles.eventRoom}>{s.room}</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
