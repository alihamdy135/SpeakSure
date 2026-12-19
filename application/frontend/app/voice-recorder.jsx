"use client";

import { useEffect, useRef, useState } from "react";

const formats = [
  ["audio/webm;codecs=opus", "webm"],
  ["audio/mp4", "m4a"],
  ["audio/ogg;codecs=opus", "ogg"]
];
const duration = 30_000;

function release(session) {
  clearTimeout(session.timer);
  session.stream?.getTracks().forEach(track => track.stop());
}

export default function VoiceRecorder({ language, disabled, onActive, onRecording, onError }) {
  const current = useRef(null);
  const [phase, setPhase] = useState("idle");

  useEffect(() => () => {
    const session = current.current;
    current.current = null;
    if (session) release(session);
  }, []);

  async function start() {
    if (current.current) return;
    const format = typeof MediaRecorder !== "undefined" && formats.find(([mime]) => MediaRecorder.isTypeSupported(mime));
    if (!navigator.mediaDevices?.getUserMedia || !format) {
      onError("Microphone recording is unavailable in this browser.");
      return;
    }

    const session = {};
    current.current = session;
    setPhase("requesting");
    onActive(true);

    function finish() {
      release(session);
      if (current.current !== session) return false;
      current.current = null;
      setPhase("idle");
      onActive(false);
      return true;
    }

    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (current.current !== session) { release(session); return; }
      const [mime, extension] = format;
      const recorder = new MediaRecorder(session.stream, { mimeType: mime, audioBitsPerSecond: 64_000 });
      const chunks = [];
      session.recorder = recorder;
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => { if (finish()) onError("Microphone recording failed. Try again."); };
      recorder.onstop = () => {
        if (!finish()) return;
        const file = new File(chunks, language.toLowerCase() + "." + extension, { type: recorder.mimeType });
        if (file.size) void onRecording(file);
        else onError("The recording is empty. Try again.");
      };
      recorder.start();
      setPhase("recording");
      session.timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, duration);
    } catch {
      if (finish()) onError("Could not start the microphone. Check browser permissions and try again.");
    }
  }

  return <button type="button" disabled={phase === "idle" ? disabled : phase !== "recording"}
    onClick={phase === "recording" ? () => {
      setPhase("finishing");
      const recorder = current.current?.recorder;
      if (recorder?.state === "recording") recorder.stop();
    } : start}>
    {{ idle: "Record " + language, requesting: "Opening microphone…", recording: "Stop " + language + " recording", finishing: "Finishing recording…" }[phase]}
  </button>;
}
