"use client";

import { useCallback, useEffect, useState } from "react";
import { exercises, grades, labels } from "../lib/exercises.js";
import { summarizeAttempts } from "../lib/activity.js";
import VoiceRecorder from "./voice-recorder.jsx";

const icons = {
  logo: <><path d="M9 3v18M15 6v12M3 9v6m18-6v6" /></>,
  transcript: <><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7m-7 4h7"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  mic: <><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  half: <><circle cx="12" cy="12" r="8"/><path d="M9 12h6"/></>,
  arrow: <path d="M6 12h12m-5-5 5 5-5 5"/>,
  refresh: <><path d="M20 8a8 8 0 1 0 .4 7M20 3v5h-5"/></>,
  wave: <path d="M2 12h4l3-7 4 14 3-7h6"/>,
  chart: <path d="M4 19h16M7 15v-3m5 3V9m5 6V5"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
};
function Icon({ name, size = 20 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}
const preview = [
  { id: "example-1", exerciseId: "meeting", english: exercises[0].english, answer: "الاجتماع يبدأ الساعة التاسعة.", grade: "partially_correct", feedback: "ذكرت وقت الاجتماع، لكن يوم الاثنين غير مذكور.", correction: exercises[0].arabic, gradeSource: "sample", input: "audio", createdAt: "2026-11-15T08:42:00Z" },
  { id: "example-2", exerciseId: "station", english: exercises[1].english, answer: "القطار يغادر من الرصيف الثالث.", grade: "correct", correction: exercises[1].arabic, gradeSource: "sample", input: "audio", createdAt: "2026-11-15T08:36:00Z" },
  { id: "example-3", exerciseId: "library", english: exercises[2].english, answer: "المكتبة مفتوحة يوم الجمعة.", grade: "incorrect", feedback: "الجملة الأصلية تقول إن المكتبة مغلقة.", correction: exercises[2].arabic, gradeSource: "sample", input: "text", createdAt: "2026-11-14T08:28:00Z" },
  { id: "example-4", exerciseId: "coffee", english: exercises[3].english, answer: "أريد قهوة بلا سكر.", grade: "correct", correction: exercises[3].arabic, gradeSource: "sample", input: "audio", createdAt: "2026-11-14T08:17:00Z" },
  { id: "example-5", exerciseId: "meeting", english: exercises[0].english, answer: "سيبدأ الاجتماع يوم الاثنين الساعة التاسعة.", grade: "correct", correction: exercises[0].arabic, gradeSource: "sample", input: "text", createdAt: "2026-11-13T08:15:00Z" },
  { id: "example-6", exerciseId: "station", english: exercises[1].english, answer: "القطار سيغادر من الرصيف.", grade: "partially_correct", feedback: "لم تذكر رقم الرصيف.", correction: exercises[1].arabic, gradeSource: "sample", input: "audio", createdAt: "2026-11-11T08:35:00Z" },
  { id: "example-7", exerciseId: "coffee", english: exercises[3].english, answer: "أريد قهوة من غير سكر.", grade: "correct", correction: exercises[3].arabic, gradeSource: "sample", input: "audio", createdAt: "2026-11-11T08:20:00Z" },
  { id: "example-8", exerciseId: "library", english: exercises[2].english, answer: "المكتبة مغلقة.", grade: "partially_correct", feedback: "لم تذكر أن المكتبة مغلقة يوم الجمعة.", correction: exercises[2].arabic, gradeSource: "sample", input: "text", createdAt: "2026-11-10T08:30:00Z" }
];
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const wave = [14, 22, 31, 19, 42, 62, 89, 77, 53, 35, 58, 104, 133, 113, 80, 62, 92, 117, 86, 49, 74, 95, 60, 39, 17, 28, 15];
const gradeIcons = { correct: "check", partially_correct: "half", incorrect: "close" };

function Watch({ status, text, language = "en", active = false }) {
  return <figure className="watch" aria-label="Smartwatch preview">
    <div className="watchBand" aria-hidden="true"/>
    <div className="watchCase" data-active={active}>
      <div className="watchFace">
        <Icon name={active ? "mic" : "wave"} size={20}/>
        <span className="watchStatus">{status}</span>
        <div className="watchText" dir={language === "ar" ? "rtl" : "ltr"} lang={language} tabIndex={0}>{text}</div>
        <div className="watchWave" aria-hidden="true">{wave.slice(8, 19).map((height, index) => <i key={index}
          style={{ "--height": height / 6 + "px", "--wave-delay": index * 45 + "ms" }}/>)}</div>
      </div>
    </div>
  </figure>;
}

const weekday = new Intl.DateTimeFormat("en", { weekday: "short" });
const chartDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

function GradeChart({ totals, total, filter, onFilter }) {
  const correct = total ? totals.correct / total * 100 : 0;
  const partial = total ? (totals.correct + totals.partially_correct) / total * 100 : 0;
  return (
    <section className="panel gradeChart" aria-labelledby="results-title">
      <div className="panelHead"><div><h2 id="results-title">Grade breakdown</h2><p>{total} {total === 1 ? "attempt" : "attempts"}</p></div><span className="panelIcon"><Icon name="check" size={19}/></span></div>
      <div className="breakdown">
        <div className="resultRing" data-empty={!total} style={{ "--correct-end": correct + "%", "--partial-end": partial + "%" }}>
          <div className="ringCenter"><strong>{total ? Math.round(correct) + "%" : "—"}</strong><span>Correct</span></div>
        </div>
        <div className="resultLegend" role="group" aria-label="Filter history by grade">
          {grades.map(grade => <button type="button" key={grade} aria-pressed={filter === grade} onClick={() => onFilter(filter === grade ? "all" : grade)}>
            <i className={"gradeSwatch " + grade}/><span>{labels[grade]}</span><strong>{totals[grade]}</strong>
          </button>)}
        </div>
      </div>
    </section>
  );
}

function ActivityChart({ days }) {
  const [activeKey, setActiveKey] = useState(null);
  const active = days.find(day => day.key === activeKey) ?? days.at(-1);
  const peak = Math.max(1, ...days.map(day => day.count));
  return (
    <section className="panel activity" aria-labelledby="activity-title">
      <div className="panelHead">
        <div><h2 id="activity-title">Practice activity</h2><p>{days.length ? chartDate.formatRange(days[0].date, days.at(-1).date) : "Daily attempt totals"}</p></div>
        <span className="panelIcon"><Icon name="chart" size={19}/></span>
      </div>
      {active ? <>
        <div className="activityPlot" role="group" aria-label="Daily attempts">
          {days.map((day, index) => <button type="button" key={day.key} aria-pressed={active.key === day.key} onClick={() => setActiveKey(day.key)}
            aria-label={chartDate.format(day.date) + ", " + day.count + (day.count === 1 ? " attempt" : " attempts")}
            style={{ "--barHeight": day.count / peak * 100 + "%", "--animation-delay": index * 45 + "ms" }}>
            <span className="track" aria-hidden="true"><span className="stack">
              {grades.map(grade => day.grades[grade] > 0 && <i key={grade} className={"gradeSwatch " + grade} style={{ flexGrow: day.grades[grade] }}/>)}
            </span></span><span>{weekday.format(day.date)}</span>
          </button>)}
        </div>
        <div className="activityDay" aria-live="polite"><strong>{chartDate.format(active.date)}</strong><span>{active.count} {active.count === 1 ? "attempt" : "attempts"}</span></div>
      </> : <p className="empty">Activity will appear here after your first attempt.</p>}
    </section>
  );
}

export default function Dashboard() {
  const [mode, setMode] = useState("loading");
  const [attempts, setAttempts] = useState([]);
  const [token, setToken] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [showConnect, setShowConnect] = useState(false);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(undefined);
  const [practice, setPractice] = useState(false);
  const [english, setEnglish] = useState("");
  const [recording, setRecording] = useState(null);
  const [transcribing, setTranscribing] = useState(false);
  const [watchResult, setWatchResult] = useState(null);
  const [watchJobId, setWatchJobId] = useState(null);
  const [inputMode, setInputMode] = useState("text");
  const [answer, setAnswer] = useState("");
  const [audio, setAudio] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [submissionId, setSubmissionId] = useState(null);
  const [device, setDevice] = useState(null);
  const piActive = ["queued", "prompting", "awaiting_start", "recording", "processing"].includes(device?.job?.status);
  const editingLocked = busy || !!recording || transcribing;
  const validPrompt = /[a-z]/i.test(english);

  function updatePrompt(value) {
    setEnglish(value);
    setSubmissionId(null);
    setWatchResult(null);
    setWatchJobId(null);
  }

  async function transcribePrompt(file) {
    setTranscribing(true);
    setNotice("");
    try {
      const body = new FormData();
      body.set("audio", file);
      const response = await fetch("/api/transcribe", { method: "POST", headers: { Authorization: "Bearer " + token }, body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (data.transcript.length > 600) {
        setNotice("The recording is too long. Record a shorter English prompt.");
        return;
      }
      updatePrompt(data.transcript);
    } catch (error) {
      setNotice(error.message || "Could not transcribe the English prompt.");
    } finally {
      setTranscribing(false);
    }
  }

  const refresh = useCallback(async (access = "", signal) => {
    try {
      const response = await fetch("/api/attempts", { cache: "no-store", signal, headers: { Authorization: "Bearer " + access } });
      const result = await response.json();
      if (response.status === 401) {
        setMode("preview");
        setAttempts(preview);
        setSelected(undefined);
        if (access) { setShowConnect(true); setNotice(result.error); }
        return;
      }
      if (!response.ok) throw new Error(result.error);
      setMode(result.mode);
      setAttempts(result.mode === "preview" ? preview : result.attempts);
      setNotice("");
    } catch (error) {
      if (signal?.aborted) return;
      setMode(current => current === "loading" ? "unavailable" : current);
      setNotice(error.message || "Sync is temporarily unavailable.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (token) void refresh(token, controller.signal);
    else void refresh("", controller.signal);
    const interval = token ? setInterval(() => { if (!document.hidden) void refresh(token, controller.signal); }, 10000) : null;
    const onFocus = () => { if (token) void refresh(token, controller.signal); };
    window.addEventListener("focus", onFocus);
    return () => { controller.abort(); clearInterval(interval); window.removeEventListener("focus", onFocus); };
  }, [token, refresh]);

  async function submit(event) {
    event.preventDefault();
    if (editingLocked || !validPrompt) return;
    if (inputMode === "audio" && !audio) { setNotice("Record or upload an Arabic answer first."); return; }
    setNotice("");
    setBusy(true);
    const id = submissionId || crypto.randomUUID();
    setSubmissionId(id);
    const headers = { Authorization: "Bearer " + token };
    let body;
    if (inputMode === "audio") {
      body = new FormData();
      body.set("exerciseId", "custom");
      body.set("english", english);
      body.set("attemptId", id);
      body.set("answerAudio", audio);
    } else {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({ exerciseId: "custom", english, answer, attemptId: id });
    }
    try {
      const response = await fetch("/api/attempts", { method: "POST", headers, body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAttempts(current => [data.attempt, ...current.filter(item => item.id !== data.attempt.id)].slice(0, 200));
      setFilter("all");
      setSelected(data.attempt);
      setWatchResult(data.attempt);
      setWatchJobId(null);
      setSubmissionId(null);
      setAnswer("");
      setAudio(null);
    } catch (error) {
      setNotice(error.message || "The attempt could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function playSpeech(value, language) {
    return new Promise(resolve => {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
        setNotice("Speech playback is unavailable. You can read the prompt and use Record without prompt audio.");
        resolve(false); return;
      }
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(value);
      utterance.lang = language;
      const voice = window.speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith(language.slice(0, 2)));
      if (voice) utterance.voice = voice;
      const timer = setTimeout(() => { window.speechSynthesis.cancel(); resolve(false); }, 30000);
      utterance.onend = () => { clearTimeout(timer); resolve(true); };
      utterance.onerror = event => {
        clearTimeout(timer);
        if (!["interrupted", "canceled"].includes(event.error)) setNotice("Speech playback failed. Check your browser's language voices.");
        resolve(false);
      };
      window.speechSynthesis.speak(utterance);
    });
  }

  useEffect(() => {
    if (!token || mode !== "live") { setDevice(null); return; }
    const controller = new AbortController();
    async function updateDevice() {
      try {
        const response = await fetch("/api/device", { headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: controller.signal });
        if (response.ok) setDevice(await response.json());
      } catch { /* Next poll recovers from temporary network failures. */ }
    }
    void updateDevice();
    const timer = setInterval(() => { if (!document.hidden) void updateDevice(); }, 4000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [token, mode]);

  async function recordOnPi(withAudio = true) {
    if (editingLocked || piActive || !validPrompt || !device?.online) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/device", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseId: "custom", english, playPrompt: withAudio })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setDevice(current => ({ ...current, job: result.job }));
      setWatchResult(null);
      setWatchJobId(result.job.id);
      setNotice(withAudio ? "Prompt sent to the Pi. Listen to its speaker, press the Pi button to start Arabic recording, then press again to stop. The result will appear here and in history." : "Request sent to the Pi. Press its button to start Arabic recording, then press again to stop. The result will appear here and in history.");
    } catch (error) { setNotice(error.message || "Could not start the Pi recording."); }
    finally { setBusy(false); }
  }

  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);

  const { totals, days } = summarizeAttempts(attempts);
  const rows = filter === "all" ? attempts : attempts.filter(item => item.grade === filter);
  const detail = selected === undefined ? attempts[0] : selected;
  const shownResult = watchResult ?? attempts.find(attempt => attempt.id === watchJobId);
  const piStatus = device?.job?.id === watchJobId ? device.job.status : null;
  const watchStatus = recording ? "Recording " + recording
    : transcribing ? "Transcribing"
    : busy ? "Working"
    : shownResult ? labels[shownResult.grade]
    : ({ queued: "Waiting for Pi", prompting: "Playing English prompt on Pi", awaiting_start: "Press Pi button to start", recording: "Recording on Pi", processing: "Assessing", completed: "Result saved", failed: "Try again" }[piStatus] || "English prompt");

  function openDetail(attempt) {
    setSelected(attempt);
    if (window.matchMedia("(max-width: 960px)").matches) {
      document.getElementById("attempt-details")?.scrollIntoView({ block: "nearest" });
    }
  }

  function filterFromChart(grade) {
    setFilter(grade);
    document.getElementById("history")?.scrollIntoView({ block: "start" });
  }

  const status = { loading: "Connecting", preview: "Guest preview", live: "Cloud sync on", unavailable: "Sync unavailable" }[mode];

  return (
    <div className="shell" id="overview">
      <header className="masthead">
        <div className="mastheadInner">
          <a className="brand" href="#overview"><span className="brandMark"><Icon name="logo" size={22}/></span>SpeakSure</a>
          <nav aria-label="Dashboard">
            <a href="#overview"><Icon name="grid" size={17}/> Overview</a>
            <a href="#charts"><Icon name="chart" size={17}/> Activity</a>
            <a href="#history"><Icon name="clock" size={17}/> History</a>
          </nav>
          <a className="flashLink" href="/flashcards" target="_blank" rel="noopener">Flashcards</a>
          <span className="connection" data-mode={mode} role="status"><span className="statusDot"/>{status}</span>
        </div>
      </header>

      <main className="content">
        <section className="hero" aria-labelledby="title">
          <div className="heroContent">
            <div className="language"><span>English</span><Icon name="arrow" size={15}/><span>Arabic</span></div>
            <h1 id="title">Translation<br/>practice<span>.</span></h1>
            <p>Review your answers and see how to improve them.</p>
            {mode === "live" && <button type="button" className="primary" disabled={editingLocked} onClick={() => { setPractice(!practice); setNotice(""); }}><Icon name="mic" size={18}/> {practice ? "Close practice" : "New attempt"}</button>}
            {mode === "preview" && <div className="choices">
              <a className="primary" href="#history">Explore sample attempts <Icon name="arrow" size={17}/></a>
              <button type="button" aria-expanded={showConnect} aria-controls="connect-dashboard" onClick={() => setShowConnect(!showConnect)}>Connect my Pi</button>
            </div>}
          </div>
          {!practice && <div className="heroWatch"><Watch status="Ready to practice" text="SpeakSure"/></div>}
        </section>

        {mode === "preview" && showConnect && <form id="connect-dashboard" className="panel unlock" onSubmit={event => { event.preventDefault(); const value = keyInput.trim(); if (value === token) void refresh(value); else setToken(value); }}><div><h2>Connect to your dashboard</h2><p>Use your dashboard key to start Pi recordings or view saved answers.</p></div><label>Access key<input type="password" required value={keyInput} onChange={event => setKeyInput(event.target.value)} /></label><button className="primary">Connect</button></form>}
        {practice && mode === "live" && <form className="panel practice" onSubmit={submit}>
          <div className="practiceFields">
          <h2>New translation attempt</h2>
          <label>English prompt<textarea required maxLength={600} disabled={editingLocked} placeholder="Type a sentence to translate" value={english} onChange={event => updatePrompt(event.target.value)}/></label>
          <div className="choices">
            <VoiceRecorder language="English" disabled={editingLocked} onActive={active => { if (active) setNotice(""); setRecording(active ? "English" : null); }}
              onRecording={transcribePrompt} onError={setNotice}/>
            <button type="button" disabled={!validPrompt || editingLocked} onClick={() => playSpeech(english, "en-US")}>Play prompt</button>
          </div>
          <div className="choices">
            <button type="button" disabled={editingLocked} aria-pressed={inputMode === "text"} onClick={() => { setInputMode("text"); setSubmissionId(null); }}>Type answer</button>
            <button type="button" disabled={editingLocked} aria-pressed={inputMode === "audio"} onClick={() => { setInputMode("audio"); setSubmissionId(null); }}>Audio answer</button>
          </div>
          {inputMode === "text" ? <label>Arabic answer<textarea dir="rtl" lang="ar" required disabled={editingLocked} maxLength={1500} value={answer} onChange={event => { setAnswer(event.target.value); setSubmissionId(null); }}/></label> :
            <div className="audioAnswer">
              <div className="choices"><VoiceRecorder language="Arabic" disabled={editingLocked} onActive={active => { if (active) setNotice(""); setRecording(active ? "Arabic" : null); }}
                onRecording={file => { setAudio(file); setSubmissionId(null); }} onError={setNotice}/></div>
              <label>Or upload an Arabic recording<input type="file" accept="audio/*,.webm,.wav,.m4a" disabled={editingLocked} onChange={event => { setAudio(event.target.files[0] ?? null); setSubmissionId(null); }}/></label>
              {audio && <p role="status">Recording ready to assess</p>}
            </div>}
          <button className="primary" disabled={editingLocked || !validPrompt}>{busy ? "Working…" : "Assess answer"}<Icon name="arrow" size={16}/></button>
          <div className="panel deviceControl">
            <h3>Raspberry Pi microphone</h3>
            <p role="status">{device?.online ? "Pi connected" : "Pi offline — check its Wi-Fi internet and device service"}{device?.job ? " · " + device.job.status : ""}</p>
            <div className="choices">
              <button type="button" disabled={editingLocked || piActive || !validPrompt || !device?.online} onClick={() => recordOnPi(true)}>Play prompt &amp; record on Pi</button>
              <button type="button" disabled={editingLocked || piActive || !validPrompt || !device?.online} onClick={() => recordOnPi(false)}>Record on Pi</button>
            </div>
            <p className="caption">With Play prompt &amp; record, the Pi speaks the English sentence. Press its physical button to start Arabic recording, then press again to stop. Progress and the result appear here and in history.</p>
            {device?.job?.error && <p role="status">{device.job.error}</p>}
          </div>
          </div>
          <Watch status={watchStatus} active={!!recording || (piActive && !!piStatus)}
            text={shownResult ? shownResult.feedback || shownResult.correction : english.trim() || "Type or record a prompt"}
            language={shownResult ? "ar" : "en"}/>
        </form>}
        {notice && <p className="notice" role="status">{notice}</p>}

        <div className="charts" id="charts">
          <ActivityChart days={days}/>
          <GradeChart totals={totals} total={attempts.length} filter={filter} onFilter={filterFromChart}/>
        </div>

        <div className="review">
          <section className="panel history" id="history" aria-labelledby="history-title">
            <div className="panelHead"><div><h2 id="history-title">Attempt history</h2><p>{mode === "preview" ? "Sample answers and corrections" : "Your latest saved translations"}</p></div><button className="outline" type="button" onClick={() => refresh(token)}><Icon name="refresh" size={16}/> Refresh</button></div>
            <div className="choices" role="group" aria-label="Filter attempts">{["all", ...grades].map(item => <button key={item} type="button" aria-pressed={item === filter} onClick={() => setFilter(item)}>{item === "all" ? "All attempts" : labels[item]}</button>)}</div>
            {rows.length ? <div className="tableWrap">
              <table>
                <thead><tr><th scope="col">English prompt</th><th scope="col">Result</th><th scope="col">Recorded</th><th scope="col"><span className="visuallyHidden">Details</span></th></tr></thead>
                <tbody>{rows.map(row => <tr key={row.id} data-selected={detail?.id === row.id}>
                  <td><strong>{row.english}</strong><small><Icon name={row.input === "audio" ? "mic" : "transcript"} size={13}/>{row.input === "audio" ? "Voice answer" : "Typed answer"}{row.gradeSource === "provisional_llm" ? " · Provisional grade" : ""}</small></td>
                  <td><span className={"badge " + row.grade}>{labels[row.grade]}</span></td>
                  <td>{dateFormat.format(new Date(row.createdAt))}</td>
                  <td><button type="button" aria-label={"View result for " + row.english} aria-pressed={detail?.id === row.id} className="rowButton" onClick={() => openDetail(row)}><Icon name="arrow" size={16}/></button></td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="empty">{mode === "locked" ? "Connect to view synced attempts." : mode === "loading" ? "Loading attempts…" : "No attempts to show."}</p>}
          </section>

          <section className="panel detail" id="attempt-details" aria-labelledby="detail-title">
            <div className="panelHead">
              <div className="detailTitle"><span className="detailIcon"><Icon name="transcript" size={19}/></span><h2 id="detail-title">Attempt details</h2></div>
              {detail && <button type="button" className="rowButton" aria-label="Close attempt details" onClick={() => setSelected(null)}><Icon name="close" size={16}/></button>}
            </div>
            {detail ? <div key={detail.id} className="detailContent">
              <span className={"badge " + detail.grade}><Icon name={gradeIcons[detail.grade]} size={14}/>{labels[detail.grade]}</span>
              <p className="detailPrompt">{detail.english}</p>
              <div className="choices">
                <button type="button" onClick={() => playSpeech(detail.english, "en-US")}>Play English prompt</button>
                <button type="button" onClick={() => playSpeech([detail.feedback, detail.correction].filter(Boolean).join(". "), "ar-EG")}>Play Arabic feedback</button>
              </div>
              <p className="caption">Audio plays on this browser device. Available voices depend on your browser and system.</p>
              {detail.gradeSource === "provisional_llm" && <p className="caption">Provisional API grade</p>}
              {detail.gradeSource === "controlled_benchmark" && <p className="caption">Experimental word-completeness grade. General translation accuracy has not been validated.</p>}
              <dl>
                <div><dt>Student answer</dt><dd dir="rtl" lang="ar">{detail.answer}</dd></div>
                {detail.feedback && <div className="feedback"><dt>Feedback</dt><dd dir="rtl" lang="ar">{detail.feedback}</dd></div>}
                <div><dt>{detail.exerciseId === "custom" ? "Suggested translation" : "Approved reference"}</dt><dd dir="rtl" lang="ar">{detail.correction}</dd></div>
              </dl>
            </div> : <p className="empty">Select an attempt to review its answer and correction.</p>}
          </section>
        </div>
      </main>
    </div>
  );
}
