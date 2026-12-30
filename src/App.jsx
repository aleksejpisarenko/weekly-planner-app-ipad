import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import "./App.css";

/* ------------------------------------------------------------------ */
/*  Constants & date helpers                                           */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "weekly-planner:v1";
const VIEW_KEY = "weekly-planner:view";

const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const DAY_SHORT = DAY_NAMES.map((d) => d.slice(0, 3));
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

const COLORS = ["blue", "purple", "green", "orange", "pink", "teal"];
const DEFAULT_COLOR = COLORS[0];

// Monday-based week start, at local midnight
function startOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const offset = (d.getDay() + 6) % 7; // Mon = 0 ... Sun = 6
  d.setDate(d.getDate() - offset);
  return d;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function addMonths(date, n) {
  return new Date(date.getFullYear(), date.getMonth() + n, 1);
}

// Local "YYYY-MM-DD" (avoids UTC shifting from toISOString)
function toKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function fromKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

// "28 Dec – 3 Jan" / "14 – 20 Dec"
function formatRange(start) {
  const end = addDays(start, 6);
  const sm = MONTHS_SHORT[start.getMonth()];
  const em = MONTHS_SHORT[end.getMonth()];
  if (start.getMonth() !== end.getMonth()) {
    return `${start.getDate()} ${sm} – ${end.getDate()} ${em}`;
  }
  return `${start.getDate()} – ${end.getDate()} ${em}`;
}

function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Untimed notes first, then by time, then by creation order
function sortNotes(list = []) {
  return [...list].sort((a, b) => {
    if (!a.time && !b.time) return a.createdAt - b.createdAt;
    if (!a.time) return -1;
    if (!b.time) return 1;
    return a.time.localeCompare(b.time) || a.createdAt - b.createdAt;
  });
}

function loadNotes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function loadView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "month" ? "month" : "week";
  } catch {
    return "week";
  }
}

const noteColor = (note) => (COLORS.includes(note.color) ? note.color : DEFAULT_COLOR);

/* ------------------------------------------------------------------ */
/*  Day cell (one box in the grid)                                     */
/* ------------------------------------------------------------------ */

function DayCell({ date, index, notes, isToday, outside, maxPills, onOpen }) {
  const key = toKey(date);
  const list = sortNotes(notes);
  const weekend = index >= 5;

  // Show what fits; the last line becomes "+N more" when it doesn't
  const overflow = list.length > maxPills;
  const shown = overflow ? list.slice(0, Math.max(maxPills - 1, 0)) : list;
  const hidden = list.length - shown.length;

  const label =
    `${DAY_NAMES[index]} ${date.getDate()} ${MONTHS[date.getMonth()]}, ` +
    (list.length === 1 ? "1 note" : `${list.length} notes`);

  return (
    <button
      type="button"
      className={[
        "cell",
        weekend && "cell--weekend",
        isToday && "cell--today",
        outside && "cell--outside",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-label={label}
      aria-current={isToday ? "date" : undefined}
      onClick={() => onOpen(key)}
    >
      <span className="cell__head">
        <span className="cell__weekday">{DAY_SHORT[index]}</span>
        <span className="cell__num">
          {date.getDate()}
          {date.getDate() === 1 && !isToday && (
            <span className="cell__month"> {MONTHS_SHORT[date.getMonth()]}</span>
          )}
        </span>
      </span>

      <span className="cell__body">
        {shown.map((n) => (
          <span
            key={n.id}
            className={`pill pill--${noteColor(n)}${n.done ? " pill--done" : ""}`}
          >
            <span className="pill__dot" />
            {n.time && <span className="pill__time">{n.time}</span>}
            <span className="pill__text">{n.text}</span>
          </span>
        ))}
        {hidden > 0 &&
          (maxPills > 0 ? (
            <span className="cell__more">+{hidden} more</span>
          ) : (
            <span className="cell__marker" />
          ))}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Day dialog: opens straight on "new note" for the tapped day.       */
/*  Notes already on that day are listed underneath for editing.       */
/* ------------------------------------------------------------------ */

function DayDialog({ dayKey, notes, onClose, onAdd, onUpdate, onDelete }) {
  const date = fromKey(dayKey);
  const dayIndex = (date.getDay() + 6) % 7;
  const list = sortNotes(notes);
  const dateLabel = `${DAY_NAMES[dayIndex]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;

  const [editingId, setEditingId] = useState(null);
  const [time, setTime] = useState("");
  const [text, setText] = useState("");
  const [color, setColor] = useState(DEFAULT_COLOR);
  const textRef = useRef(null);

  // Cursor in the text field as soon as the dialog opens
  useEffect(() => {
    textRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const startEdit = (note) => {
    setEditingId(note.id);
    setTime(note.time || "");
    setText(note.text);
    setColor(noteColor(note));
    textRef.current?.focus();
  };

  const save = () => {
    const clean = text.trim();
    if (!clean) return;
    if (editingId) onUpdate(dayKey, editingId, { time, text: clean, color });
    else onAdd(dayKey, { time, text: clean, color });
    onClose();
  };

  const remove = (id) => {
    onDelete(dayKey, id);
    if (id === editingId) {
      setEditingId(null);
      setTime("");
      setText("");
    }
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`${editingId ? "Edit note" : "New note"}, ${dateLabel}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__bar">
          <button type="button" className="dialog__action" onClick={onClose}>
            Cancel
          </button>
          <div className="dialog__heading">
            <h2 className="dialog__title">{editingId ? "Edit note" : "New note"}</h2>
            <div className="dialog__date">{dateLabel}</div>
          </div>
          <button
            type="button"
            className="dialog__action dialog__action--primary"
            disabled={!text.trim()}
            onClick={save}
          >
            {editingId ? "Save" : "Add"}
          </button>
        </div>

        <div className="composer">
          <textarea
            ref={textRef}
            className="composer__text"
            aria-label="Note"
            placeholder="What's the plan?"
            value={text}
            rows={2}
            enterKeyHint="done"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Return saves; Shift+Return makes a new line
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                save();
              }
            }}
          />

          <div className="composer__row">
            <label className="composer__label" htmlFor="note-time">Time</label>
            {time && (
              <button type="button" className="composer__clear" onClick={() => setTime("")}>
                Clear
              </button>
            )}
            <input
              id="note-time"
              type="time"
              className="composer__time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>

          <div className="composer__row">
            <span className="composer__label" id="note-color">Colour</span>
            <div className="swatches" role="radiogroup" aria-labelledby="note-color">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={c === color}
                  aria-label={c}
                  className={`swatch swatch--${c}${c === color ? " swatch--on" : ""}`}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>
        </div>

        {list.length > 0 && (
          <>
            <h3 className="dialog__section">Already on this day</h3>
            <ul className="dialog__list">
              {list.map((n) => (
                <li
                  key={n.id}
                  className={[
                    "entry",
                    `entry--${noteColor(n)}`,
                    n.done && "entry--done",
                    n.id === editingId && "entry--editing",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <button
                    type="button"
                    className={`entry__check${n.done ? " entry__check--on" : ""}`}
                    aria-label={n.done ? "Mark as not done" : "Mark as done"}
                    onClick={() => onUpdate(dayKey, n.id, { done: !n.done })}
                  >
                    {n.done && (
                      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                        <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>

                  <button type="button" className="entry__body" onClick={() => startEdit(n)}>
                    <span className="entry__text">{n.text}</span>
                    <span className="entry__time">{n.time || "Any time"}</span>
                  </button>

                  <button
                    type="button"
                    className="entry__delete"
                    aria-label="Delete note"
                    onClick={() => remove(n.id)}
                  >
                    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                      <path d="M5 6h10M8 6V4.5h4V6M6.5 6l.7 10h5.6l.7-10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  App                                                                */
/* ------------------------------------------------------------------ */

export default function App() {
  const [notes, setNotes] = useState(loadNotes);
  const [view, setView] = useState(loadView); // "week" | "month"
  const [cursor, setCursor] = useState(() => startOfWeek(new Date()));
  const [dir, setDir] = useState(null); // "next" | "prev": slide direction
  const [openDay, setOpenDay] = useState(null);
  const [maxPills, setMaxPills] = useState(3);
  const touchStart = useRef(null);
  const wrapRef = useRef(null);

  const today = new Date();
  const todayKey = toKey(today);

  /* ---------- what is on screen ---------- */
  // Week view: `cursor` is the Monday. Month view: `cursor` is the 1st.
  const weekStart = startOfWeek(cursor);
  const monthStart = startOfMonth(cursor);

  const weeks = [];
  if (view === "week") {
    weeks.push(weekStart);
  } else {
    const nextMonth = addMonths(monthStart, 1);
    for (let w = startOfWeek(monthStart); w < nextMonth; w = addDays(w, 7)) weeks.push(w);
  }

  // A week belongs to the month its Thursday falls in
  const titleDate = view === "week" ? addDays(weekStart, 3) : monthStart;
  const periodKey = `${view}:${toKey(view === "week" ? weekStart : monthStart)}`;

  /* ---------- persistence ---------- */
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch {
      /* storage full or unavailable */
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* ignore */
    }
  }, [view]);

  /* ---------- how many pills fit in a cell ---------- */
  const rowCount = weeks.length;
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const cell = wrap.querySelector(".cell");
      if (!cell) return;
      const cs = getComputedStyle(cell);
      const step = parseFloat(cs.getPropertyValue("--pill-step")) || 20;
      const head = parseFloat(cs.getPropertyValue("--cell-head")) || 0;
      setMaxPills(Math.max(0, Math.floor((cell.clientHeight - head) / step)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [view, rowCount]);

  /* ---------- CRUD ---------- */
  const addNote = useCallback((key, { time, text, color }) => {
    setNotes((prev) => ({
      ...prev,
      [key]: [
        ...(prev[key] || []),
        { id: uid(), time, text, color, done: false, createdAt: Date.now() },
      ],
    }));
  }, []);

  const updateNote = useCallback((key, id, patch) => {
    setNotes((prev) => ({
      ...prev,
      [key]: (prev[key] || []).map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  }, []);

  const deleteNote = useCallback((key, id) => {
    setNotes((prev) => {
      const list = (prev[key] || []).filter((n) => n.id !== id);
      const next = { ...prev };
      if (list.length) next[key] = list;
      else delete next[key];
      return next;
    });
  }, []);

  const closeDialog = useCallback(() => setOpenDay(null), []);

  /* ---------- navigation ---------- */
  const goTo = (date) => {
    const target = view === "week" ? startOfWeek(date) : startOfMonth(date);
    const current = view === "week" ? weekStart : monthStart;
    if (target.getTime() === current.getTime()) return;
    setDir(target > current ? "next" : "prev");
    setCursor(target);
  };

  const next = () => goTo(view === "week" ? addDays(weekStart, 7) : addMonths(monthStart, 1));
  const prev = () => goTo(view === "week" ? addDays(weekStart, -7) : addMonths(monthStart, -1));

  const changeView = (v) => {
    if (v === view) return;
    setDir(null);
    if (v === "month") {
      setCursor(startOfMonth(titleDate));
    } else {
      // Land on this week if it is in the month on screen, else on the month's first week
      const inMonth =
        today.getFullYear() === monthStart.getFullYear() &&
        today.getMonth() === monthStart.getMonth();
      // (+3 days picks the first week whose Thursday is in this month)
      setCursor(startOfWeek(inMonth ? today : addDays(monthStart, 3)));
    }
    setView(v);
  };

  /* ---------- swipe gestures ---------- */
  const onTouchStart = (e) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };

  const onTouchEnd = (e) => {
    if (!touchStart.current || openDay) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.current.x;
    const dy = t.clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      dx < 0 ? next() : prev();
    }
  };

  return (
    <div className="app">
      <header className="toolbar">
        <button
          type="button"
          className="icon-btn"
          aria-label="New note for today"
          onClick={() => setOpenDay(todayKey)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <div className="segmented" role="group" aria-label="View">
          {["week", "month"].map((v) => (
            <button
              key={v}
              type="button"
              className={`segmented__item${v === view ? " segmented__item--on" : ""}`}
              aria-pressed={v === view}
              onClick={() => changeView(v)}
            >
              {v === "week" ? "Week" : "Month"}
            </button>
          ))}
        </div>

        <div className="toolbar__nav">
          <button
            type="button"
            className="icon-btn"
            onClick={prev}
            aria-label={view === "week" ? "Previous week" : "Previous month"}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={next}
            aria-label={view === "week" ? "Next week" : "Next month"}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </header>

      <div className="titlebar">
        <div className="title-wrap">
          <h1 className="title">
            {MONTHS[titleDate.getMonth()]} <span className="title__year">{titleDate.getFullYear()}</span>
          </h1>
          {view === "week" && (
            <p className="subtitle">
              Week {isoWeek(weekStart)} · {formatRange(weekStart)}
            </p>
          )}
          {/* Invisible native date picker over the title: tap to jump */}
          <input
            type="date"
            className="title__picker"
            aria-label="Jump to a date"
            value={toKey(view === "week" ? weekStart : monthStart)}
            onChange={(e) => e.target.value && goTo(fromKey(e.target.value))}
          />
        </div>

        <button type="button" className="today-btn" onClick={() => goTo(new Date())}>
          Today
        </button>
      </div>

      <div className={`weekdays weekdays--${view}`} aria-hidden="true">
        {DAY_SHORT.map((d, i) => (
          <span key={d} className={`weekdays__day${i >= 5 ? " weekdays__day--weekend" : ""}`}>
            {d}
          </span>
        ))}
      </div>

      <main
        className="grid-wrap"
        ref={wrapRef}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          key={periodKey}
          className={`grid grid--${view}`}
          data-dir={dir || undefined}
          style={{ "--rows": weeks.length }}
        >
          {weeks.map((ws) =>
            DAY_NAMES.map((_, i) => {
              const date = addDays(ws, i);
              const key = toKey(date);
              return (
                <DayCell
                  key={key}
                  date={date}
                  index={i}
                  notes={notes[key]}
                  isToday={key === todayKey}
                  outside={view === "month" && date.getMonth() !== monthStart.getMonth()}
                  maxPills={maxPills}
                  onOpen={setOpenDay}
                />
              );
            })
          )}
        </div>
      </main>

      {openDay && (
        <DayDialog
          key={openDay}
          dayKey={openDay}
          notes={notes[openDay]}
          onClose={closeDialog}
          onAdd={addNote}
          onUpdate={updateNote}
          onDelete={deleteNote}
        />
      )}
    </div>
  );
}
