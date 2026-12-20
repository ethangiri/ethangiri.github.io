/* Arizona time helpers match worker/src/time.ts. TUTORING_API is the live Worker.
   A local preview does not call it, so it cannot create a real hold. */
(function () {
const TUTORING_API = "https://ethangiri-tutoring.corelogicllc.workers.dev";
const PHOENIX = "America/Phoenix";
const FIRST_HOUR = 8;
const LAST_HOUR = 20;
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function phoenixParts(date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: PHOENIX,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const out = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  if (out.hour === "24") out.hour = "00";
  return out;
}

function phoenixMidnightUtc(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 7, 0, 0)).toISOString();
}

function addDays(date, days) {
  const start = phoenixMidnightUtc(date);
  if (!start) return null;
  const parts = phoenixParts(new Date(new Date(start).getTime() + days * 24 * 60 * 60 * 1000));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function slotIso(date, hour) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match || hour < FIRST_HOUR || hour > LAST_HOUR) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hour + 7, 0, 0)).toISOString();
}

function phoenixToday() {
  const parts = phoenixParts(new Date());
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function mondayOf(date) {
  const midnight = phoenixMidnightUtc(date);
  const label = new Intl.DateTimeFormat("en-US", { timeZone: PHOENIX, weekday: "short" }).format(new Date(midnight));
  const index = WEEK.indexOf(label);
  if (index < 0) return date;
  return addDays(date, -index);
}

function weekDates(monday) {
  return WEEK.map((_, index) => addDays(monday, index));
}

function hourLabel(hour) {
  const suffix = hour < 12 ? "AM" : "PM";
  const clock = hour % 12 === 0 ? 12 : hour % 12;
  return `${clock} ${suffix}`;
}

function hourRange(hour) {
  return `${hourLabel(hour)}–${hourLabel(hour + 1)}`;
}

function dayHeader(date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: PHOENIX, weekday: "short", day: "numeric" }).format(
    new Date(phoenixMidnightUtc(date)),
  );
}

function dateKey(iso) {
  const parts = phoenixParts(new Date(iso));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function formatClock(iso) {
  return new Intl.DateTimeFormat("en-US", { timeZone: PHOENIX, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

function formatRange(iso) {
  const end = new Date(new Date(iso).getTime() + 60 * 60 * 1000);
  return `${formatClock(iso)}–${formatClock(end.toISOString())}`;
}

function formatSpan(startIso, endIso) {
  return `${formatClock(startIso)}–${formatClock(endIso)}`;
}

function longDay(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: PHOENIX,
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date(phoenixMidnightUtc(date)));
}

function formatSlot(iso) {
  const start = new Date(iso);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: PHOENIX,
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(start);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: PHOENIX, hour: "numeric", minute: "2-digit" });
  return `${day}, ${time.format(start)}–${time.format(end)}`;
}

function formatWeek(monday) {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: PHOENIX, month: "short", day: "numeric" });
  const start = fmt.format(new Date(phoenixMidnightUtc(monday)));
  const end = fmt.format(new Date(phoenixMidnightUtc(addDays(monday, 6))));
  return `${start} – ${end}`;
}

function apiUrl(path) {
  return `${TUTORING_API.replace(/\/$/, "")}${path}`;
}

async function api(path, options = {}) {
  const host = location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]") {
    const error = new Error("This preview does not use the live calendar. Open the public site to reserve an hour.");
    error.status = 0;
    throw error;
  }
  const headers = new Headers(options.headers || {});
  if (options.json !== undefined) headers.set("content-type", "application/json");
  if (options.auth) {
    const token = sessionStorage.getItem("tutoringAdmin");
    if (token) headers.set("authorization", `Bearer ${token}`);
  }
  let response;
  try {
    response = await fetch(apiUrl(path), {
      method: options.method || "GET",
      headers,
      body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
    });
  } catch {
    const error = new Error("The booking calendar isn't reachable. Email giri.ethan@gmail.com or call (602) 551-6373.");
    error.status = 0;
    throw error;
  }
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok || data === null) {
    const fallback = response.status === 401
      ? "Sign in again to edit availability."
      : "The booking calendar isn't reachable from this page yet. Email giri.ethan@gmail.com or call (602) 551-6373.";
    const error = new Error((data && data.error) || fallback);
    error.status = response.status;
    throw error;
  }
  return data;
}

function renderTable(container, monday, renderCell) {
  const table = document.createElement("table");
  table.className = "cal";
  const caption = document.createElement("caption");
  caption.textContent = "One-hour blocks, Arizona time.";
  table.append(caption);
  const headRow = document.createElement("tr");
  const corner = document.createElement("th");
  corner.scope = "col";
  corner.textContent = "Time";
  headRow.append(corner);
  for (const date of weekDates(monday)) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = dayHeader(date);
    headRow.append(th);
  }
  const thead = document.createElement("thead");
  thead.append(headRow);
  const tbody = document.createElement("tbody");
  for (let hour = FIRST_HOUR; hour <= LAST_HOUR; hour += 1) {
    const row = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = hourLabel(hour);
    row.append(label);
    for (const date of weekDates(monday)) {
      const cell = document.createElement("td");
      cell.append(renderCell(date, hour) || document.createElement("span"));
      row.append(cell);
    }
    tbody.append(row);
  }
  table.append(thead, tbody);
  container.replaceChildren(table);
}

function renderDays(container, monday, renderCell) {
  const wrap = document.createElement("div");
  wrap.className = "day-list";
  for (const date of weekDates(monday)) {
    const chips = document.createElement("div");
    chips.className = "hour-chips";
    let any = false;
    for (let hour = FIRST_HOUR; hour <= LAST_HOUR; hour += 1) {
      const node = renderCell(date, hour);
      if (!node) continue;
      any = true;
      chips.append(node);
    }
    if (!any) continue;
    const section = document.createElement("section");
    const heading = document.createElement("h4");
    heading.textContent = longDay(date);
    section.append(heading, chips);
    wrap.append(section);
  }
  container.replaceChildren(wrap);
}

function useNarrowCalendar() {
  return window.matchMedia("(max-width: 700px)").matches;
}

function renderCalendar(container, monday, renderCell) {
  if (useNarrowCalendar()) renderDays(container, monday, renderCell);
  else renderTable(container, monday, renderCell);
}

function serviceLabel(service) {
  if (service === "music") return "Clarinet";
  if (service === "math") return "Math";
  return "Lesson";
}

function icsUrl(iso, summary) {
  const start = new Date(iso);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const stamp = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ethan Giri//Lessons//EN",
    "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@ethangiri.com`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${summary}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
}

function mountPublicCalendar(options) {
  const calendar = document.getElementById("calendar");
  const status = document.getElementById("status");
  const reserve = document.getElementById("reserve");
  const reserveTitle = document.getElementById("reserveTitle");
  const form = document.getElementById("reserveForm");
  const confirmed = document.getElementById("confirmed");
  const confirmedText = document.getElementById("confirmedText");
  const icsLink = document.getElementById("icsLink");
  const OPEN_DAYS = 10;
  const LOOKAHEAD_DAYS = 56;
  const CHUNK_DAYS = 14;
  let pageStarts = [phoenixToday()];
  let pageIndex = 0;
  let shown = [];
  let more = false;
  let slots = [];
  let selected = null;
  let icsObjectUrl = "";
  let busy = false;
  let turnstileId = null;

  if (!document.querySelector("script[data-turnstile]")) {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.turnstile = "true";
    document.head.append(script);
  }

  function turnstileReady() {
    return new Promise((resolve) => {
      if (window.turnstile) {
        resolve();
        return;
      }
      const started = Date.now();
      const timer = setInterval(() => {
        if (window.turnstile || Date.now() - started > 8000) {
          clearInterval(timer);
          resolve();
        }
      }, 50);
    });
  }

  async function showCheck() {
    const container = document.getElementById("turnstile");
    if (!container) return;
    await turnstileReady();
    if (!window.turnstile) return;
    if (turnstileId != null) {
      window.turnstile.reset(turnstileId);
      return;
    }
    const config = await api("/api/turnstile");
    if (!config.sitekey) return;
    turnstileId = window.turnstile.render(container, { sitekey: config.sitekey, action: "book" });
  }

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = kind ? `msg ${kind}` : "msg";
  }

  function hideReserve() {
    selected = null;
    reserve.hidden = true;
    form.reset();
  }

  function rangeLabel(days) {
    if (!days.length) return "Open hours";
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: PHOENIX, month: "short", day: "numeric" });
    const first = fmt.format(new Date(phoenixMidnightUtc(days[0].date)));
    const last = fmt.format(new Date(phoenixMidnightUtc(days[days.length - 1].date)));
    return first === last ? first : `${first} – ${last}`;
  }

  function daysFromSlots(list) {
    const days = [];
    for (const slot of list) {
      const date = dateKey(slot.startsAt);
      const last = days[days.length - 1];
      if (last && last.date === date) last.slots.push(slot);
      else days.push({ date, slots: [slot] });
    }
    return days;
  }

  function showPager(button, on) {
    button.classList.toggle("is-off", !on);
    button.disabled = !on;
    button.tabIndex = on ? 0 : -1;
    button.setAttribute("aria-hidden", on ? "false" : "true");
  }

  function render() {
    document.getElementById("rangeLabel").textContent = rangeLabel(shown);
    showPager(document.getElementById("earlierDays"), pageIndex > 0);
    showPager(document.getElementById("laterDays"), more);
    const wrap = document.createElement("div");
    wrap.className = "day-list";
    for (const day of shown) {
      const section = document.createElement("section");
      const heading = document.createElement("h4");
      heading.textContent = longDay(day.date);
      const chips = document.createElement("div");
      chips.className = "hour-chips";
      for (const slot of day.slots) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "slot open" + (selected && selected.id === slot.id ? " selected" : "");
        button.textContent = formatRange(slot.startsAt);
        button.setAttribute("aria-label", `Reserve ${formatSlot(slot.startsAt)}`);
        button.addEventListener("click", () => pick(slot));
        chips.append(button);
      }
      section.append(heading, chips);
      wrap.append(section);
    }
    calendar.replaceChildren(wrap);
  }

  function pick(slot) {
    selected = slot;
    confirmed.hidden = true;
    reserve.hidden = false;
    reserveTitle.textContent = formatSlot(slot.startsAt);
    setStatus("");
    render();
    reserve.scrollIntoView({ block: "nearest" });
    showCheck().catch(() => setStatus("The person check didn't load. Refresh the page and try again.", "error"));
  }

  async function collect(start) {
    const horizon = addDays(phoenixToday(), LOOKAHEAD_DAYS);
    const found = [];
    let cursor = start;
    let extra = false;
    while (cursor && horizon && cursor < horizon && !extra) {
      let to = addDays(cursor, CHUNK_DAYS);
      if (!to || to > horizon) to = horizon;
      if (!(to > cursor)) break;
      const data = await api(`/api/slots?from=${cursor}&to=${to}`);
      for (const day of daysFromSlots(data.slots)) {
        if (day.date < start) continue;
        if (found.length === OPEN_DAYS) {
          extra = true;
          break;
        }
        found.push(day);
      }
      cursor = to;
    }
    return { found, extra };
  }

  async function load() {
    if (confirmed.hidden) setStatus("Loading open hours…");
    try {
      const result = await collect(pageStarts[pageIndex]);
      shown = result.found;
      more = result.extra;
      slots = shown.flatMap((day) => day.slots);
      if (selected && !slots.some((slot) => slot.id === selected.id)) hideReserve();
      if (confirmed.hidden) {
        if (!shown.length) setStatus(pageIndex === 0 ? "No open hours yet." : "Nothing else is open yet.");
        else if (shown.length < OPEN_DAYS) setStatus("Nothing else is open yet.");
        else setStatus("");
      }
      render();
    } catch (error) {
      if (!confirmed.hidden) return;
      shown = [];
      more = false;
      slots = [];
      render();
      setStatus(error.message, "error");
    }
  }

  document.getElementById("earlierDays").addEventListener("click", () => {
    if (pageIndex === 0) return;
    pageIndex -= 1;
    hideReserve();
    load();
  });
  document.getElementById("laterDays").addEventListener("click", () => {
    if (!more || !shown.length) return;
    const next = addDays(shown[shown.length - 1].date, 1);
    if (!next) return;
    pageStarts = pageStarts.slice(0, pageIndex + 1);
    pageStarts.push(next);
    pageIndex += 1;
    hideReserve();
    load();
  });
  document.getElementById("cancelPick").addEventListener("click", () => {
    hideReserve();
    render();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selected || busy) return;
    busy = true;
    const button = document.getElementById("reserveBtn");
    button.disabled = true;
    const slotId = selected.id;
    try {
      if (turnstileId == null) await showCheck();
      let token = "";
      const started = Date.now();
      while (Date.now() - started < 8000) {
        if (!selected || selected.id !== slotId) return;
        token = turnstileId != null && window.turnstile ? window.turnstile.getResponse(turnstileId) : "";
        if (token) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (!selected || selected.id !== slotId) return;
      if (!token) {
        setStatus(
          !window.turnstile || turnstileId == null
            ? "The person check didn't load. Refresh the page and try again."
            : "Confirm you are a person, then try again.",
          "error",
        );
        return;
      }
      const body = Object.fromEntries(new FormData(form));
      const phone = typeof body.phone === "string" ? body.phone.trim() : "";
      const data = await api("/api/bookings", {
        method: "POST",
        json: {
          slotId,
          service: options.service,
          studentName: body.studentName,
          email: body.email,
          phone: body.phone,
          topic: body.topic,
          "cf-turnstile-response": token,
        },
      });
      hideReserve();
      confirmed.hidden = false;
      confirmedText.textContent = phone
        ? `${formatSlot(data.booking.startsAt)} is held for ${data.booking.studentName}. Ethan was notified. He will confirm by email and by text message.`
        : `${formatSlot(data.booking.startsAt)} is held for ${data.booking.studentName}. Ethan was notified. He will confirm by email.`;
      if (icsObjectUrl) URL.revokeObjectURL(icsObjectUrl);
      icsObjectUrl = icsUrl(data.booking.startsAt, options.summary);
      icsLink.href = icsObjectUrl;
      setStatus("");
      await load();
    } catch (error) {
      if (!confirmed.hidden) return;
      await load();
      if (confirmed.hidden) setStatus(error.message, "error");
    } finally {
      busy = false;
      button.disabled = false;
      if (turnstileId != null && window.turnstile) window.turnstile.reset(turnstileId);
    }
  });

  matchMedia("(max-width: 700px)").addEventListener("change", render);
  load();
}

(function () {
  const toggle = document.getElementById("navToggle");
  const links = document.getElementById("navLinks");
  if (!toggle || !links) return;
  const label = toggle.querySelector(".nav-toggle-label");

  function setOpen(open) {
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (label) label.textContent = open ? "Close" : "Menu";
  }

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  links.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setOpen(false));
  });

  const bookToggle = document.getElementById("bookToggle");
  const bookMenu = document.getElementById("bookMenu");

  function setBookOpen(open) {
    if (!bookToggle || !bookMenu) return;
    bookMenu.hidden = !open;
    bookToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (bookToggle && bookMenu) {
    bookToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      setBookOpen(bookMenu.hidden);
    });
    document.addEventListener("click", (event) => {
      if (bookMenu.hidden) return;
      if (bookToggle.contains(event.target) || bookMenu.contains(event.target)) return;
      setBookOpen(false);
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setOpen(false);
    setBookOpen(false);
  });

  window.matchMedia("(min-width: 861px)").addEventListener("change", (event) => {
    if (event.matches) setOpen(false);
  });
})();

window.Tutoring = {
  FIRST_HOUR,
  LAST_HOUR,
  api,
  phoenixToday,
  mondayOf,
  addDays,
  slotIso,
  formatSlot,
  formatWeek,
  formatRange,
  formatSpan,
  dateKey,
  weekDates,
  longDay,
  hourLabel,
  hourRange,
  renderCalendar,
  useNarrowCalendar,
  serviceLabel,
  icsUrl,
  mountPublicCalendar,
};
})();
