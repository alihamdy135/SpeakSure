"use client";

import { useEffect, useState } from "react";
import { cardForSlot, categories, flashcardDay, slotMs } from "../../lib/flashcard-clock.js";

const headers = token => ({ Authorization: "Bearer " + token });

export default function Flashcards() {
  const [key, setKey] = useState("");
  const [token, setToken] = useState("");
  const [category, setCategory] = useState("");
  const [deck, setDeck] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [clock, setClock] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let timer;
    async function refresh() {
      let delay = 10000;
      try {
        const response = await fetch("/api/flashcards", { headers: headers(token), signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setDeck(data);
        setError("");
        if (data.category && !data.cards) delay = 2000;
      } catch (error) {
        if (!controller.signal.aborted) setError(error.message);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, delay);
      }
    }
    refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [token, reload]);

  useEffect(() => {
    if (!deck) return;
    const started = performance.now();
    function tick() { setClock(deck.serverTime + performance.now() - started); }
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [deck]);

  async function saveTopic(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/flashcards", {
        method: "PUT", headers: { ...headers(token), "Content-Type": "application/json" },
        body: JSON.stringify({ category })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setDeck(current => current ? { ...current, category, cards: null } : null);
      setCategory("");
      setReload(value => value + 1);
      setError("");
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  const cards = deck?.day === flashcardDay(clock) ? deck.cards : null;
  const slot = Math.floor(clock / slotMs);
  const card = cards && cardForSlot(cards, slot);
  const remaining = Math.ceil((slotMs - clock % slotMs) / 1000);
  return (
    <div className="shell">
      <header className="masthead"><div className="mastheadInner">
        <a className="brand" href="/">SpeakSure</a>
        <a href="/">Translation practice</a>
      </div></header>
      <main className="content flashcards">
        <section className="panel">
          <p className="flashTopic">English → Arabic</p>
          <h1>Daily flashcards</h1>
          <p className="caption">Ten vocabulary words appear inside complete English sentences with Arabic translations. The same card rotates on the Pi display.</p>
          {!deck && <form className="flashForm" onSubmit={event => {
            event.preventDefault();
            setToken(key.trim());
            setKey("");
            setReload(value => value + 1);
          }}>
            <label>Dashboard access key<input required type="password" value={key} onChange={event => setKey(event.target.value)} /></label>
            <button className="primary">Connect</button>
          </form>}
          {deck && <form className="flashForm" onSubmit={saveTopic}>
            <label>Vocabulary topic
              <select required value={category || deck.category || ""} onChange={event => setCategory(event.target.value)}>
                <option value="" disabled>Choose a topic</option>
                {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <button className="primary" disabled={saving || !category}>Save topic</button>
          </form>}
          {error && <p role="alert">{error}</p>}
        </section>
        {deck?.category && <section className="panel flashCard" aria-label="Current flashcard">
          {card ? <>
            <p className="flashTopic">{card.review ? "From your translation practice" : categories[deck.category]}</p>
            <div aria-live="polite">
              <p className="flashFocus">Focus word: <strong>{card.word || "—"}</strong></p>
              <h2 lang="en">{card.english}</h2>
              <p lang="ar" dir="rtl">{card.arabic}</p>
            </div>
            <progress aria-label="Seconds until the next card" max="10" value={remaining} />
            <p className="caption">Next card in {remaining} s</p>
            {!cards.some(item => item.review) && <p className="caption">Complete a translation with a correction to get a review word in a future deck.</p>}
          </> : <p role="status">Preparing today’s deck…</p>}
        </section>}
      </main>
    </div>
  );
}
