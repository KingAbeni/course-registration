import { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './Student.module.css';

const DAYS  = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const HOURS = Array.from({ length: 13 }, (_, i) => i + 7); // 7 AM – 7 PM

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

const DAY_START = 7 * 60; // 7:00 AM in minutes
const GRID_PX   = 56;     // px per hour slot

export default function Timetable() {
  const [entries, setEntries]   = useState([]);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    api.get('/registrations/timetable')
      .then(({ data }) => setEntries(data.timetable))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className={styles.empty}>Loading timetable…</p>;

  // Build a map: day → list of {entry, schedule} for the grid
  const byDay = {};
  DAYS.forEach((d) => (byDay[d] = []));

  entries.forEach((entry, idx) => {
    (entry.schedules || []).forEach((s) => {
      if (byDay[s.day]) {
        byDay[s.day].push({ entry, s, color: COLORS[idx % COLORS.length] });
      }
    });
  });

  const hasAnySchedule = entries.some((e) => e.schedules?.length > 0);

  return (
    <div>
      <h1 className={styles.pageTitle}>My Timetable</h1>

      {entries.length === 0 ? (
        <p className={styles.empty}>No registered courses yet. Browse courses to register.</p>
      ) : !hasAnySchedule ? (
        <p className={styles.empty}>Schedules not yet assigned for your courses.</p>
      ) : (
        <>
          {/* Legend */}
          <div className={styles.legend}>
            {entries.map((e, i) => (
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
              {HOURS.map((h) => (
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
                  style={{ height: HOURS.length * GRID_PX }}
                >
                  {/* Hour grid lines */}
                  {HOURS.map((h) => (
                    <div
                      key={h}
                      className={styles.gridLine}
                      style={{ top: (h - 7) * GRID_PX }}
                    />
                  ))}

                  {byDay[day].map(({ entry, s, color }, idx) => {
                    const top    = (toMinutes(s.start_time) - DAY_START) / 60 * GRID_PX;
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
