import { ArrowLeft, ArrowRight, Headphones, Mic, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { MascotPicko } from "../components/MascotPicko";
import { Fretboard } from "../components/Fretboard";
import { playChord, playFeedbackSound, playSequence, playTimedSequence, playTone, resumeAudio } from "../audio/engine";
import { isWithinTolerance } from "../audio/pitchDetection";
import { noteNameForMidi, pitchClassName, type FretPosition } from "../music/fretboard";
import { matchesPitchClassSequence } from "../music/chords";
import { PageHeader } from "../components/PageHeader";
import { getExercise } from "../data/exercises";
import { buildChordQuestions, buildFretboardQuestions, buildNoteQuestions, buildPhraseQuestions } from "../data/questions";
import { buildArpeggioQuestions, buildQualityQuestions } from "../data/harmony";
import { EXERCISE_TITLE, QUALITY_LABEL, SKILL_LABEL } from "../data/skillLabels";
import { recordChord } from "../audio/chord/chordSession";
import type { PitchCaptureResult } from "../hooks/usePitchCapture";
import { useMicrophone } from "../microphone/MicrophoneProvider";
import { useMicrophoneSpaceToggle } from "../hooks/useMicrophoneSpaceToggle";
import { useScreenWakeLock } from "../hooks/useScreenWakeLock";
import { midiForRootName, noteByName, PITCH_NOTES, type ChordQuality, type NoteName } from "../types/music";
import type { ExerciseDefinition } from "../types/curriculum";
import { useProgress } from "../progress/ProgressProvider";
import { nextExerciseForDay } from "../progress/selectors";
import { useI18n } from "../i18n";

interface RoundOutcome {
  correct: boolean;
  attempts: number;
}

/** One slot of a phrase answer: what was played, and what it sounded like. */
interface PhraseEntry {
  label: string;
  midi: number;
}

const SESSION_KEY = "advance-guitar:exercise-session:v1";

interface StoredSession { key: string; roundIndex: number; scores: boolean[] }

function loadSession(key: string): StoredSession | undefined {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as StoredSession | null;
    return parsed && parsed.key === key && Array.isArray(parsed.scores) && parsed.roundIndex > 0 ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function storeSession(session: StoredSession | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* Resume is a convenience only. */ }
}

/** Keyed by exercise and day so moving to another exercise starts from a clean state. */
export function ExercisePage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  return <ExerciseSession key={`${id}:${searchParams.get("day") ?? ""}:${searchParams.get("from") ?? ""}`} />;
}

function ExerciseSession() {
  const { t } = useI18n();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const exercise = id ? getExercise(id) : undefined;
  const { recordResult, snapshot } = useProgress();
  const contextDay = Number(searchParams.get("day")) || exercise?.day || 0;
  const fromLibrary = searchParams.get("from") === "library";
  const backTarget = fromLibrary ? "/library" : contextDay > 0 ? `/day/${contextDay}` : "/library";
  const sessionKey = `${id}:${contextDay}`;
  const [resumed] = useState(() => loadSession(sessionKey));
  const startedAt = useRef(Date.now());
  const [roundIndex, setRoundIndex] = useState(resumed?.roundIndex ?? 0);
  const [finished, setFinished] = useState(false);
  const [roundScores, setRoundScores] = useState<boolean[]>(resumed?.scores ?? []);
  const microphone = useMicrophone();
  useScreenWakeLock();
  // Harmony drills are day-independent, so they have no day to report to.
  const supportsMicrophone = exercise?.skill === "ear" || exercise?.skill === "phrase"
    || (exercise?.skill === "harmony" && (exercise.harmony?.mode === "arpeggio" || exercise.harmony?.mode === "strum"));

  useMicrophoneSpaceToggle({
    enabled: Boolean(exercise && supportsMicrophone && snapshot.settings.answerMode === "microphone"),
    state: microphone.state,
    start: microphone.start,
    stop: microphone.stop,
  });

  if (!exercise) {
    return <Navigate to="/library" replace />;
  }
  const titleKey = EXERCISE_TITLE[exercise.id];
  const exerciseTitle = titleKey ? t(titleKey)
    : exercise.skill === "ear" ? t(SKILL_LABEL.ear)
    : exercise.skill === "phrase" ? (exercise.day >= 20 ? t("sixNotePhrases") : t(SKILL_LABEL.phrase))
    : exercise.skill === "fretboard" ? t(SKILL_LABEL.fretboard)
    : exercise.skill === "harmony" ? t(SKILL_LABEL.harmony) : t(SKILL_LABEL.chord);

  function handleRound(outcome: RoundOutcome) {
    if (outcome.correct) {
      playFeedbackSound("correct", snapshot.settings.volume);
    } else {
      playFeedbackSound("incorrect", snapshot.settings.volume);
    }

    recordResult({
      exerciseId: exercise!.id,
      day: contextDay,
      skill: exercise!.skill,
      correct: outcome.correct,
      attempts: outcome.attempts,
      durationMs: Date.now() - startedAt.current,
    });
    const nextScores = [...roundScores, outcome.correct];
    setRoundScores(nextScores);
    startedAt.current = Date.now();
    if (roundIndex + 1 >= exercise!.rounds) {
      setFinished(true);
      storeSession(null);
      playFeedbackSound("complete", snapshot.settings.volume);
    } else {
      setRoundIndex(roundIndex + 1);
      storeSession({ key: sessionKey, roundIndex: roundIndex + 1, scores: nextScores });
    }
  }

  function restart() {
    setRoundIndex(0);
    setFinished(false);
    setRoundScores([]);
    storeSession(null);
    startedAt.current = Date.now();
  }

  // Calculate current streak of correct answers
  let currentStreak = 0;
  for (let i = roundScores.length - 1; i >= 0; i--) {
    if (roundScores[i]) currentStreak++;
    else break;
  }

  return (
    <div className="page exercise-page">
      <PageHeader
        eyebrow={exercise.day > 0 ? t("weekDay", { week: Math.ceil(exercise.day / 7), day: exercise.day }) : t(SKILL_LABEL[exercise.skill])}
        title={exerciseTitle}
        actions={<Link className="button button--secondary" to={backTarget}><ArrowLeft size={16} />{t("goBack")}</Link>}
      />
      {finished ? (
        <CompletionPanel exercise={exercise} day={contextDay} scores={roundScores} onRestart={restart} fromLibrary={fromLibrary} />
      ) : (
        <>
          <div className="round-progress">
            <span style={{ width: `${((roundIndex + 1) / exercise.rounds) * 100}%` }} />
          </div>
          <div className="round-info-bar">
            <p className="round-label">{t("round", { current: roundIndex + 1, total: exercise.rounds })}{resumed && roundIndex === resumed.roundIndex ? ` · ${t("resumed")}` : ""}</p>
            {currentStreak >= 2 ? (
              <span className="combo-badge">{t("streakCorrect", { count: currentStreak })}</span>
            ) : null}
          </div>
          <ExerciseRound key={`${exercise.id}-${roundIndex}`} exercise={exercise} roundIndex={roundIndex} onRound={handleRound} microphone={microphone} />
        </>
      )}
    </div>
  );
}

function CompletionPanel({ exercise, day, scores, onRestart, fromLibrary = false }: { exercise: ExerciseDefinition; day: number; scores: readonly boolean[]; onRestart: () => void; fromLibrary?: boolean }) {
  const { t } = useI18n();
  const { snapshot } = useProgress();
  const navigate = useNavigate();
  const correct = scores.filter(Boolean).length;
  const nextId = !fromLibrary && day > 0 ? nextExerciseForDay(snapshot, day, exercise.id) : undefined;
  const backTarget = fromLibrary ? "/library" : day > 0 ? `/day/${day}` : "/library";
  const primaryTarget = nextId ? `/exercise/${nextId}?day=${day}` : backTarget;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.repeat || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && ["BUTTON", "A", "INPUT", "TEXTAREA"].includes(event.target.tagName)) return;
      event.preventDefault();
      navigate(primaryTarget);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate, primaryTarget]);

  return (
    <section className="panel completion-panel">
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "1rem" }}>
        <MascotPicko mood="celebrate" size={88} />
      </div>
      <p className="eyebrow">{t("greatJob")}</p>
      <h2>{correct === scores.length ? t("perfectRun") : t("performPractice", { count: scores.length })}</h2>
      <p>{t("roundSummary", { correct, helped: scores.length - correct })}</p>
      <div className="button-row button-row--center">
        <button className="button button--secondary" type="button" onClick={onRestart}><RotateCcw size={16} />{t("practiceAnother")}</button>
        <Link className="button button--primary" to={primaryTarget} autoFocus>
          {nextId ? t("nextExercise") : !fromLibrary && day > 0 ? t("finishDay") : t("backTo", { page: t("library") })} <ArrowRight size={16} /> <span className="keycap-badge keycap-badge--inverse">Enter</span>
        </Link>
      </div>
    </section>
  );
}

function ExerciseRound({ exercise, roundIndex, onRound, microphone }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void; microphone: PitchCaptureResult }) {
  if (exercise.skill === "ear") return <NoteRound exercise={exercise} roundIndex={roundIndex} onRound={onRound} microphone={microphone} />;
  if (exercise.skill === "phrase") return <PhraseRound exercise={exercise} roundIndex={roundIndex} onRound={onRound} microphone={microphone} />;
  if (exercise.skill === "fretboard") return <FretboardRound exercise={exercise} roundIndex={roundIndex} onRound={onRound} />;
  if (exercise.skill === "harmony") {
    if (exercise.harmony?.mode === "arpeggio") {
      return <ArpeggioRound exercise={exercise} roundIndex={roundIndex} onRound={onRound} microphone={microphone} />;
    }
    if (exercise.harmony?.mode === "strum") {
      return <StrumRound exercise={exercise} roundIndex={roundIndex} onRound={onRound} microphone={microphone} />;
    }
    return <QualityRound exercise={exercise} roundIndex={roundIndex} onRound={onRound} microphone={microphone} />;
  }
  return <ChordRound exercise={exercise} roundIndex={roundIndex} onRound={onRound} />;
}

function NoteRound({ exercise, roundIndex, onRound, microphone }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void; microphone: PitchCaptureResult }) {
  const { t, language } = useI18n();
  const questions = useMemo(() => buildNoteQuestions(exercise), [exercise]);
  const question = questions[roundIndex];
  const { snapshot } = useProgress();
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const { stablePitch, consumeStablePitch } = microphone;

  useEffect(() => {
    setAttempts(0);
    setFeedback(null);
    setRevealed(false);
  }, [question.id]);

  // Play the target note as soon as the round appears: the player needs both
  // hands on the guitar, so pressing a button first is impractical.
  const autoPlayedRef = useRef<string | null>(null);
  useEffect(() => {
    if (autoPlayedRef.current === question.id) return;
    autoPlayedRef.current = question.id;
    if (!("AudioContext" in window)) return;
    void playReference();
  }, [question.id]);

  useEffect(() => {
    if (snapshot.settings.answerMode !== "microphone" || !stablePitch || revealed) return;
    const target = noteByName(question.target);
    if (isWithinTolerance(stablePitch, target.midi)) {
      consumeStablePitch();
      onRound({ correct: true, attempts: attempts + 1 });
    }
  }, [attempts, consumeStablePitch, onRound, question.target, revealed, snapshot.settings.answerMode, stablePitch]);

  async function playReference() {
    await resumeAudio();
    microphone.suppressDetection(1_200);
    playTone({ midi: noteByName(question.target).midi, timbre: question.timbre, delay: 0.15, duration: 0.9, volume: snapshot.settings.volume });
  }

  async function playTonicReference() {
    await resumeAudio();
    microphone.suppressDetection(1_250);
    playTone({ midi: 60, timbre: "piano", delay: 0.1, duration: 1, volume: snapshot.settings.volume });
  }

  function answer(note: NoteName) {
    if (note === question.target) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    const guessed = noteByName(note).midi;
    const target = noteByName(question.target).midi;
    setFeedback(language === "de"
      ? `${note} ist ${guessed > target ? t("noteHigh") : t("noteLow")} als der Zielton. ${guessed > target ? t("moveHigher") : t("moveLower")}`
      : `${note} is ${guessed > target ? t("noteHigh") : t("noteLow")} than the target. ${guessed > target ? t("moveHigher") : t("moveLower")}`);
  }

  // Keyboard shortcut listener: R to replay, C for tonic, numbers 1-9 for choices
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.repeat
        || event.defaultPrevented
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target.tagName)))
      ) return;

      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        void playReference();
      } else if (key === "c") {
        event.preventDefault();
        void playTonicReference();
      } else if (key >= "1" && key <= "9") {
        const index = parseInt(key, 10) - 1;
        if (index < question.choices.length) {
          event.preventDefault();
          answer(question.choices[index]);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [question.choices, question.target, playReference, playTonicReference, answer]);

  return (
    <section className="practice-panel panel">
      <div className="practice-panel__header">
        <div><p className="eyebrow">{t("listenHumFind")}</p><h2>{t("listenTarget")}</h2></div>
        <div className="button-row">
          <button className="button button--quiet" type="button" onClick={() => void playTonicReference()}>
            {t("onlyC")} <span className="keycap-badge">C</span>
          </button>
          <button className="button button--primary" type="button" onClick={() => void playReference()}>
            <Headphones size={17} />{t("playTargetNote")} <span className="keycap-badge keycap-badge--inverse">R</span>
          </button>
        </div>
      </div>
      <p className="practice-instruction">{t("notePracticeHelp", { count: question.choices.length })}</p>
      <div className="answer-grid">
        {question.choices.map((note, index) => (
          <button className="note-button" type="button" key={note} onClick={() => answer(note)}>
            <span className="note-button__keycap">{index + 1}</span>
            {note}
            <small>{noteByName(note).degree} {t("degree")}</small>
          </button>
        ))}
      </div>
      {feedback ? <p className="inline-feedback" role="status">{feedback} {t("triedCount", { count: attempts })}.</p> : null}
      {revealed ? <p className="inline-feedback inline-feedback--answer">{t("answerIs", { note: question.target, degree: noteByName(question.target).degree })}</p> : null}
      <div className="practice-footer">
        <span>{t("triedCount", { count: attempts })}</span>
        <button className="button button--quiet" type="button" onClick={() => { setRevealed(true); onRound({ correct: false, attempts: Math.max(attempts, 1) }); }}>{t("revealAndContinue")}</button>
      </div>
      {snapshot.settings.answerMode === "microphone" ? (
        <div className="mic-strip">
          <Mic aria-hidden="true" size={17} />
          <span>{microphone.state === "listening"
            ? microphone.suppressed
              ? t("playingReference")
              : microphone.pitch ? t("identify", { frequency: microphone.pitch.frequency.toFixed(1) }) : t("stopMic")
            : t("startMicSpace")}</span>
          {microphone.state === "listening" ? <button className="text-action" type="button" onClick={microphone.stop}>{t("stop")}</button> : <button className="text-action" type="button" onClick={() => void microphone.start()} disabled={microphone.state === "requesting"}><Volume2 size={14} />{t("enableMic")}</button>}
        </div>
      ) : null}
    </section>
  );
}

function PhraseRound({ exercise, roundIndex, onRound, microphone }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void; microphone: PitchCaptureResult }) {
  const { t, language } = useI18n();
  const questions = useMemo(() => buildPhraseQuestions(exercise), [exercise]);
  const question = questions[roundIndex];
  const { snapshot } = useProgress();
  const [answer, setAnswer] = useState<readonly PhraseEntry[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { stablePitch, consumeStablePitch } = microphone;

  const targetMidis = useMemo(() => question.target.map((note) => noteByName(note).midi), [question.target]);
  const poolLabels = useMemo(
    () => new Map(exercise.notePool.map((note) => [noteByName(note).midi, note as string])),
    [exercise.notePool],
  );

  useEffect(() => {
    setAnswer([]);
    setAttempts(0);
    setFeedback(null);
  }, [question.id]);

  // Hear the phrase before reproducing it, without reaching for a button.
  const autoPlayedRef = useRef<string | null>(null);
  useEffect(() => {
    if (autoPlayedRef.current === question.id) return;
    autoPlayedRef.current = question.id;
    if (!("AudioContext" in window)) return;
    void playReference();
  }, [question.id]);

  // Every detected note is recorded, right or wrong, and a full phrase is graded
  // straight away so the player never has to reach for the keyboard.
  useEffect(() => {
    if (snapshot.settings.answerMode !== "microphone" || !stablePitch || answer.length >= question.target.length) return;
    consumeStablePitch();
    pushEntry({
      midi: stablePitch.midi,
      label: poolLabels.get(stablePitch.midi) ?? noteNameForMidi(stablePitch.midi, language),
    }, true);
  }, [answer.length, consumeStablePitch, language, poolLabels, question.target.length, snapshot.settings.answerMode, stablePitch]);

  async function playReference() {
    await resumeAudio();
    const delay = 0.15 + playTimedSequence(question.target.map((note) => noteByName(note).midi), question.timbre, question.rhythm, 0.15);
    // Leave a margin so the speaker's tail is not mistaken for a played note.
    microphone.suppressDetection(delay * 1_000 + 400);
    return delay;
  }

  async function playTonicReference() {
    await resumeAudio();
    microphone.suppressDetection(1_250);
    playTone({ midi: 60, timbre: "piano", delay: 0.1, duration: 1, volume: snapshot.settings.volume });
  }

  function pushEntry(entry: PhraseEntry, autoSubmit: boolean) {
    if (answer.length >= question.target.length) return;
    setFeedback(null);
    const next = [...answer, entry];
    setAnswer(next);
    if (autoSubmit && next.length === question.target.length) grade(next, "auto");
  }

  function grade(entries: readonly PhraseEntry[], mode: "auto" | "manual") {
    const correct = entries.every((entry, index) => entry.midi === targetMidis[index]);
    if (correct) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    const firstMismatch = entries.findIndex((entry, index) => entry.midi !== targetMidis[index]);
    const actual = entries[firstMismatch].midi;
    const expected = targetMidis[firstMismatch];
    setAttempts(attempts + 1);

    if (mode === "auto") {
      // Played on the guitar: clear the slots so the next attempt starts clean.
      setAnswer([]);
      setFeedback(language === "de"
        ? `Ton ${firstMismatch + 1} war ${actual > expected ? "zu hoch" : "zu tief"}. Höre die Melodie noch einmal und spiele sie erneut.`
        : `Note ${firstMismatch + 1} was ${actual > expected ? "too high" : "too low"}. Listen again and play the phrase once more.`);
      return;
    }

    setFeedback(language === "de"
      ? `Ton ${firstMismatch + 1} ist ${actual > expected ? "zu hoch" : "zu tief"}. Behalte die anderen Töne bei und ändere diesen.`
      : `Note ${firstMismatch + 1} is ${actual > expected ? "too high" : "too low"}. Keep the other notes and adjust this one.`);
  }

  function submit() {
    if (answer.length !== question.target.length) return;
    grade(answer, "manual");
  }

  // Keyboard shortcut listener: R to replay, C for tonic, Backspace to delete last, Enter to submit
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.repeat
        || event.defaultPrevented
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target.tagName)))
      ) return;

      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        void playReference();
      } else if (key === "c") {
        event.preventDefault();
        void playTonicReference();
      } else if (event.key === "Backspace") {
        event.preventDefault();
        setAnswer((current) => current.slice(0, -1));
        setFeedback(null);
      } else if (event.key === "Enter" && answer.length === question.target.length) {
        event.preventDefault();
        submit();
      } else if (key >= "1" && key <= "9") {
        const index = parseInt(key, 10) - 1;
        if (index < exercise.notePool.length) {
          event.preventDefault();
          const note = exercise.notePool[index];
          pushEntry({ label: note, midi: noteByName(note).midi }, false);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [answer.length, exercise.notePool, playReference, playTonicReference, question.target.length, submit]);

  return (
    <section className="practice-panel panel">
      <div className="practice-panel__header">
        <div><p className="eyebrow">{t("phraseLabel")} · {question.target.length} notes</p><h2>{t("phrasePractice")}</h2></div>
        <div className="button-row">
          <button className="button button--quiet" type="button" onClick={() => void playTonicReference()}>
            {t("onlyC")} <span className="keycap-badge">C</span>
          </button>
          <button className="button button--primary" type="button" onClick={() => void playReference()}>
            <Headphones size={17} />{language === "de" ? "Melodie abspielen" : "Play phrase"} <span className="keycap-badge keycap-badge--inverse">R</span>
          </button>
        </div>
      </div>
      <p className="practice-instruction">{t("phraseHelp")}</p>
      <div className="phrase-slots">
        {question.target.map((_, index) => (
          <span
            className={answer[index] ? "is-filled" : index === answer.length ? "is-active-slot" : ""}
            key={`${question.id}-slot-${index}`}
            onClick={() => {
              if (index < answer.length) {
                setAnswer((current) => current.slice(0, index));
              }
            }}
            title={index < answer.length ? t("undoHere") : undefined}
            style={{ cursor: index < answer.length ? "pointer" : "default" }}
          >
            {answer[index]?.label ?? "?"}
          </span>
        ))}
      </div>
      <div className="answer-grid answer-grid--compact">
        {exercise.notePool.map((note, index) => (
          <button
            className="note-button"
            type="button"
            key={note}
            onClick={() => pushEntry({ label: note, midi: noteByName(note).midi }, false)}
          >
            <span className="note-button__keycap">{index + 1}</span>
            {note}
          </button>
        ))}
      </div>
      {feedback ? <p className="inline-feedback" role="status">{feedback}</p> : null}
      <div className="practice-footer">
        <button className="button button--quiet" type="button" onClick={() => { setAnswer([]); setFeedback(null); }}><RotateCcw size={15} />{t("clearArrangement")}</button>
        <button className="button button--primary" type="button" onClick={submit} disabled={answer.length !== question.target.length}>
          {t("submitPhrase")} <span className="keycap-badge keycap-badge--inverse">Enter</span>
        </button>
      </div>
      {snapshot.settings.answerMode === "microphone" ? (
        <div className="mic-strip">
          <Mic aria-hidden="true" size={17} />
          <span>{microphone.state === "listening"
            ? microphone.suppressed
              ? t("playingReference")
              : answer.length < question.target.length
                ? (language === "de" ? `Warte auf Ton ${answer.length + 1}` : `Waiting for note ${answer.length + 1}`)
                : t("phraseCaptured")
            : t("startMicSpace")}</span>
          {microphone.state === "listening" ? <button className="text-action" type="button" onClick={microphone.stop}>{t("stop")}</button> : <button className="text-action" type="button" onClick={() => void microphone.start()} disabled={microphone.state === "requesting"}>{t("enableMic")}</button>}
        </div>
      ) : null}
    </section>
  );
}

function ChordRound({ exercise, roundIndex, onRound }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void }) {
  const { t, language } = useI18n();
  const questions = useMemo(() => buildChordQuestions(exercise, language), [exercise, language]);
  const question = questions[roundIndex];
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => { setAttempts(0); setFeedback(null); }, [question.id]);

  function answer(choice: string) {
    if (choice === question.answer) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    setAttempts(attempts + 1);
    setFeedback(t("wrongNote", { choice }));
  }

  async function playChordReference() {
    await resumeAudio();
    const rootName = question.answer.charAt(0);
    const minor = question.answer.endsWith("m");
    const root = midiForRootName(rootName);
    playTone({ midi: root, timbre: "guitar", duration: 0.7 });
    playChord([root, root + (minor ? 3 : 4), root + 7], "guitar", 1.1, 0.1);
  }

  // Keyboard shortcut listener: 1-4 for choices, R for chord reference
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.repeat
        || event.defaultPrevented
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target.tagName)))
      ) return;

      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        void playChordReference();
      } else if (key >= "1" && key <= "9") {
        const index = parseInt(key, 10) - 1;
        if (index < question.choices.length) {
          event.preventDefault();
          answer(question.choices[index]);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [playChordReference, question.choices, answer]);

  return (
    <section className="practice-panel panel">
      <div className="practice-panel__header">
        <div><p className="eyebrow">{t("skillChord")}</p><h2>{question.prompt}</h2></div>
        <button className="button button--secondary" type="button" onClick={() => void playChordReference()}>
          <Volume2 size={16} />{t("chordReference")}
        </button>
      </div>
      <div className="choice-answer-grid">
        {question.choices.map((choice, index) => (
          <button className="choice-button" type="button" key={choice} onClick={() => answer(choice)}>
            <span className="choice-button__keycap">{index + 1}</span>
            {choice}
          </button>
        ))}
      </div>
      {feedback ? <p className="inline-feedback" role="status">{feedback} {t("triedCount", { count: attempts })}.</p> : null}
      <div className="practice-footer">
        <span>{t("keyInstructions", { count: attempts })}</span>
      </div>
    </section>
  );
}

function QualityRound({ exercise, roundIndex, onRound, microphone }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void; microphone: PitchCaptureResult }) {
  const { t, language } = useI18n();
  const questions = useMemo(() => buildQualityQuestions(exercise, language), [exercise, language]);
  const question = questions[roundIndex];
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setAttempts(0);
    setFeedback(null);
    setRevealed(false);
  }, [question.id]);

  // The chord has to sound on its own: the player's hands are on the guitar.
  const autoPlayedRef = useRef<string | null>(null);
  useEffect(() => {
    if (autoPlayedRef.current === question.id) return;
    autoPlayedRef.current = question.id;
    if (!("AudioContext" in window)) return;
    void playChordBlock();
  }, [question.id]);

  async function playChordBlock() {
    await resumeAudio();
    microphone.suppressDetection(1_200);
    playChord(question.voicing, "piano", 1.1, 0.05);
  }

  async function playChordArpeggio() {
    await resumeAudio();
    // Spreading the chord out is the usual scaffold for hearing the third.
    const duration = playSequence(question.voicing, "piano", 0.6, 0.05);
    microphone.suppressDetection(duration * 1_000 + 400);
  }

  function answer(choice: ChordQuality) {
    if (revealed) return;
    if (choice === question.quality) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    setAttempts(attempts + 1);
    setFeedback(t("qualityWrong", { choice: t(QUALITY_LABEL[choice]) }));
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.repeat
        || event.defaultPrevented
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target.tagName)))
      ) return;

      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        void playChordBlock();
      } else if (key === "a") {
        event.preventDefault();
        void playChordArpeggio();
      } else if (key >= "1" && key <= "9") {
        const index = parseInt(key, 10) - 1;
        if (index < question.choices.length) {
          event.preventDefault();
          answer(question.choices[index]);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [question.choices, question.quality, attempts, revealed]);

  return (
    <section className="practice-panel panel">
      <div className="practice-panel__header">
        <div><p className="eyebrow">{t(EXERCISE_TITLE[exercise.id])}</p><h2>{t("qualityPrompt")}</h2></div>
        <div className="button-row">
          <button className="button button--quiet" type="button" onClick={() => void playChordArpeggio()}>
            {t("playArpeggio")} <span className="keycap-badge">A</span>
          </button>
          <button className="button button--primary" type="button" onClick={() => void playChordBlock()}>
            <Headphones size={17} />{t("qualityReference")} <span className="keycap-badge keycap-badge--inverse">R</span>
          </button>
        </div>
      </div>
      <p className="practice-instruction">{t("qualityInstruction")}</p>
      <div className="choice-answer-grid">
        {question.choices.map((quality, index) => (
          <button className="choice-button" type="button" key={quality} onClick={() => answer(quality)}>
            <span className="choice-button__keycap">{index + 1}</span>
            {t(QUALITY_LABEL[quality])}
          </button>
        ))}
      </div>
      {feedback ? <p className="inline-feedback" role="status">{feedback} {t("triedCount", { count: attempts })}.</p> : null}
      {revealed ? <p className="inline-feedback inline-feedback--answer">{t("qualityAnswer", { symbol: question.symbol })}</p> : null}
      <div className="practice-footer">
        <span>{t("triedCount", { count: attempts })}</span>
        {revealed ? (
          <button className="button button--primary" type="button" onClick={() => onRound({ correct: false, attempts: Math.max(attempts, 1) })}>{t("continueLabel")}</button>
        ) : (
          <button className="button button--quiet" type="button" onClick={() => setRevealed(true)}>{t("revealAnswer")}</button>
        )}
      </div>
    </section>
  );
}

function StrumRound({ exercise, roundIndex, onRound, microphone }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void; microphone: PitchCaptureResult }) {
  const { t, language } = useI18n();
  const questions = useMemo(() => buildQualityQuestions(exercise, language), [exercise, language]);
  const question = questions[roundIndex];
  const { snapshot } = useProgress();
  const microphoneMode = snapshot.settings.answerMode === "microphone";
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [heard, setHeard] = useState<ChordQuality | null>(null);
  const { chord, chordReading, consumeChord } = microphone;
  const missedSinceRef = useRef<number | null>(null);
  const missedLoggedRef = useRef(false);

  useEffect(() => {
    setAttempts(0);
    setFeedback(null);
    setRevealed(false);
    setHeard(null);
  }, [question.id]);

  // A chord detected before this round began (while another page was open)
  // must not answer it; only a fresh estimate counts.
  const staleChordRef = useRef(chord);
  useEffect(() => {
    if (microphoneMode) consumeChord();
  }, [consumeChord, microphoneMode, question.id]);

  const autoPlayedRef = useRef<string | null>(null);
  useEffect(() => {
    if (autoPlayedRef.current === question.id) return;
    autoPlayedRef.current = question.id;
    if (!("AudioContext" in window)) return;
    void playChordBlock();
  }, [question.id]);

  // A strum the detector cannot name is not graded at all: the player is asked
  // to strum again instead of being told they are wrong. It is still logged,
  // because otherwise the measurement would never see the cases the detector
  // silently refused.
  useEffect(() => {
    const reading = chordReading;
    if (!microphoneMode || revealed) return;
    if (!reading || !reading.active) {
      missedSinceRef.current = null;
      missedLoggedRef.current = false;
      return;
    }
    if (reading.decided) {
      missedSinceRef.current = null;
      missedLoggedRef.current = false;
      return;
    }

    const now = performance.now();
    missedSinceRef.current ??= now;
    if (missedLoggedRef.current || now - missedSinceRef.current < 900) return;
    missedLoggedRef.current = true;
    recordChord({
      at: new Date().toISOString(),
      kind: "graded",
      heard: null,
      target: question.quality,
      rootPitchClass: null,
      score: reading.score,
      margin: reading.margin,
      notes: reading.notes,
      correct: false,
    });
  }, [chordReading, microphoneMode, question.quality, revealed]);

  useEffect(() => {
    if (!microphoneMode || revealed || !chord || chord === staleChordRef.current) return;
    consumeChord();
    setHeard(chord.quality);
    const correct = chord.quality === question.quality;
    recordChord({
      at: new Date().toISOString(),
      kind: "graded",
      heard: chord.quality,
      target: question.quality,
      rootPitchClass: chord.rootPitchClass,
      score: chord.score,
      margin: chord.margin,
      notes: chord.notes,
      correct,
    });
    if (correct) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    setAttempts(attempts + 1);
    setFeedback(t("strumWrong", { choice: t(QUALITY_LABEL[chord.quality]) }));
  }, [attempts, chord, consumeChord, microphoneMode, onRound, question.quality, revealed, t]);

  async function playChordBlock() {
    await resumeAudio();
    microphone.suppressDetection(1_200);
    playChord(question.voicing, "piano", 1.1, 0.05);
  }

  async function playChordArpeggio() {
    await resumeAudio();
    const duration = playSequence(question.voicing, "piano", 0.6, 0.05);
    microphone.suppressDetection(duration * 1_000 + 400);
  }

  function answer(choice: ChordQuality) {
    if (revealed) return;
    if (choice === question.quality) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    setAttempts(attempts + 1);
    setFeedback(t("qualityWrong", { choice: t(QUALITY_LABEL[choice]) }));
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.repeat
        || event.defaultPrevented
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target.tagName)))
      ) return;

      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        void playChordBlock();
      } else if (key === "a") {
        event.preventDefault();
        void playChordArpeggio();
      } else if (!microphoneMode && key >= "1" && key <= "9") {
        const index = parseInt(key, 10) - 1;
        if (index < question.choices.length) {
          event.preventDefault();
          answer(question.choices[index]);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [attempts, feedback, microphoneMode, question.choices, question.quality, revealed]);

  return (
    <section className="practice-panel panel">
      <div className="practice-panel__header">
        <div><p className="eyebrow">{t(EXERCISE_TITLE[exercise.id])}</p><h2>{t("strumPrompt")}</h2></div>
        <div className="button-row">
          <button className="button button--quiet" type="button" onClick={() => void playChordArpeggio()}>
            {t("playArpeggio")} <span className="keycap-badge">A</span>
          </button>
          <button className="button button--primary" type="button" onClick={() => void playChordBlock()}>
            <Headphones size={17} />{t("qualityReference")} <span className="keycap-badge keycap-badge--inverse">R</span>
          </button>
        </div>
      </div>
      <p className="practice-instruction">{microphoneMode ? t("strumInstruction") : t("strumManualInstruction")}</p>
      {microphoneMode ? null : (
        <div className="choice-answer-grid">
          {question.choices.map((quality, index) => (
            <button className="choice-button" type="button" key={quality} onClick={() => answer(quality)}>
              <span className="choice-button__keycap">{index + 1}</span>
              {t(QUALITY_LABEL[quality])}
            </button>
          ))}
        </div>
      )}
      {feedback ? <p className="inline-feedback" role="status">{feedback} {t("triedCount", { count: attempts })}.</p> : null}
      {revealed ? <p className="inline-feedback inline-feedback--answer">{t("strumAnswer", { symbol: question.symbol, quality: t(QUALITY_LABEL[question.quality]) })}</p> : null}
      <div className="practice-footer">
        <span>{t("triedCount", { count: attempts })}</span>
        {revealed ? (
          <button className="button button--primary" type="button" onClick={() => onRound({ correct: false, attempts: Math.max(attempts, 1) })}>{t("continueLabel")}</button>
        ) : (
          <button className="button button--quiet" type="button" onClick={() => setRevealed(true)}>{t("revealAnswer")}</button>
        )}
      </div>
      {microphoneMode ? (
        <div className="mic-strip">
          <Mic aria-hidden="true" size={17} />
          <span>{microphone.state === "listening"
            ? microphone.suppressed
              ? t("playingReference")
              : heard ? t("strumHeard", { quality: t(QUALITY_LABEL[heard]) }) : t("strumWaiting")
            : t("startMicSpace")}</span>
          {microphone.state === "listening" ? <button className="text-action" type="button" onClick={microphone.stop}>{t("stop")}</button> : <button className="text-action" type="button" onClick={() => void microphone.start()} disabled={microphone.state === "requesting"}><Volume2 size={14} />{t("enableMic")}</button>}
        </div>
      ) : null}
    </section>
  );
}

function ArpeggioRound({ exercise, roundIndex, onRound, microphone }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void; microphone: PitchCaptureResult }) {
  const { t, language } = useI18n();
  const questions = useMemo(() => buildArpeggioQuestions(exercise, language), [exercise, language]);
  const question = questions[roundIndex];
  const { snapshot } = useProgress();
  const target = question.targetPitchClasses;
  const microphoneMode = snapshot.settings.answerMode === "microphone";
  const [answer, setAnswer] = useState<readonly number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const { stablePitch, consumeStablePitch } = microphone;

  useEffect(() => {
    setAnswer([]);
    setAttempts(0);
    setFeedback(null);
    setRevealed(false);
  }, [question.id]);

  const autoPlayedRef = useRef<string | null>(null);
  useEffect(() => {
    if (autoPlayedRef.current === question.id) return;
    autoPlayedRef.current = question.id;
    if (!("AudioContext" in window)) return;
    void playChordBlock();
  }, [question.id]);

  // Each detected note fills the next slot. Pitch classes are compared, so the
  // player may use any octave of the chord tone on the neck.
  useEffect(() => {
    if (!microphoneMode || !stablePitch || revealed || answer.length >= target.length) return;
    consumeStablePitch();
    pushTone(stablePitch.midi);
  }, [answer.length, consumeStablePitch, microphoneMode, revealed, stablePitch, target.length]);

  async function playChordBlock() {
    await resumeAudio();
    microphone.suppressDetection(1_200);
    playChord(question.voicing, "piano", 1.1, 0.05);
  }

  async function playChordArpeggio() {
    await resumeAudio();
    const duration = playSequence(question.voicing, "piano", 0.6, 0.05);
    microphone.suppressDetection(duration * 1_000 + 400);
  }

  function pushTone(midi: number) {
    if (revealed || answer.length >= target.length) return;
    setFeedback(null);
    const next = [...answer, ((midi % 12) + 12) % 12];
    setAnswer(next);
    if (next.length === target.length) grade(next);
  }

  function grade(tones: readonly number[]) {
    if (matchesPitchClassSequence(tones, target)) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    const mismatch = tones.findIndex((pitchClass, index) => pitchClass !== target[index]);
    setAttempts(attempts + 1);
    // A failed attempt restarts from the root rather than leaving a half-right chord.
    setAnswer([]);
    setFeedback(t("arpeggioWrong", {
      index: mismatch + 1,
      note: pitchClassName(tones[mismatch], language),
      expected: pitchClassName(target[mismatch], language),
    }));
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.repeat
        || event.defaultPrevented
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target.tagName)))
      ) return;

      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        void playChordBlock();
      } else if (key === "a") {
        event.preventDefault();
        void playChordArpeggio();
      } else if (event.key === "Backspace") {
        event.preventDefault();
        setAnswer((current) => current.slice(0, -1));
        setFeedback(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [question.id]);

  return (
    <section className="practice-panel panel">
      <div className="practice-panel__header">
        <div><p className="eyebrow">{t("chordTones")}</p><h2>{t("arpeggioPrompt")}</h2></div>
        <div className="button-row">
          <button className="button button--quiet" type="button" onClick={() => void playChordArpeggio()}>
            {t("playArpeggio")} <span className="keycap-badge">A</span>
          </button>
          <button className="button button--primary" type="button" onClick={() => void playChordBlock()}>
            <Headphones size={17} />{t("qualityReference")} <span className="keycap-badge keycap-badge--inverse">R</span>
          </button>
        </div>
      </div>
      <p className="practice-instruction">{microphoneMode ? t("arpeggioInstruction") : t("arpeggioManualInstruction")}</p>
      <div className="phrase-slots">
        {target.map((_, index) => (
          <span
            className={answer[index] !== undefined ? "is-filled" : index === answer.length ? "is-active-slot" : ""}
            key={`${question.id}-tone-${index}`}
            onClick={() => {
              if (index < answer.length) {
                setAnswer((current) => current.slice(0, index));
                setFeedback(null);
              }
            }}
            title={index < answer.length ? t("undoHere") : undefined}
            style={{ cursor: index < answer.length ? "pointer" : "default" }}
          >
            {answer[index] === undefined ? "?" : pitchClassName(answer[index], language)}
          </span>
        ))}
      </div>
      {microphoneMode ? null : (
        <div className="answer-grid answer-grid--compact">
          {Array.from({ length: 12 }, (_, pitchClass) => (
            <button className="note-button" type="button" key={pitchClass} onClick={() => pushTone(pitchClass)}>
              {pitchClassName(pitchClass, language)}
            </button>
          ))}
        </div>
      )}
      {feedback ? <p className="inline-feedback" role="status">{feedback}</p> : null}
      {revealed ? (
        <p className="inline-feedback inline-feedback--answer">
          {t("arpeggioAnswer", { symbol: question.symbol, tones: target.map((pitchClass) => pitchClassName(pitchClass, language)).join(" – ") })}
        </p>
      ) : null}
      <div className="practice-footer">
        <span>{t("triedCount", { count: attempts })}</span>
        <div className="button-row">
          {revealed ? null : (
            <button className="button button--quiet" type="button" onClick={() => { setAnswer([]); setFeedback(null); }}><RotateCcw size={15} />{t("clearArrangement")}</button>
          )}
          {revealed ? (
            <button className="button button--primary" type="button" onClick={() => onRound({ correct: false, attempts: Math.max(attempts, 1) })}>{t("continueLabel")}</button>
          ) : (
            <button className="button button--quiet" type="button" onClick={() => setRevealed(true)}>{t("revealAnswer")}</button>
          )}
        </div>
      </div>
      {microphoneMode ? (
        <div className="mic-strip">
          <Mic aria-hidden="true" size={17} />
          <span>{microphone.state === "listening"
            ? microphone.suppressed
              ? t("playingReference")
              : answer.length < target.length ? t("arpeggioWaiting", { index: answer.length + 1 }) : t("phraseCaptured")
            : t("startMicSpace")}</span>
          {microphone.state === "listening" ? <button className="text-action" type="button" onClick={microphone.stop}>{t("stop")}</button> : <button className="text-action" type="button" onClick={() => void microphone.start()} disabled={microphone.state === "requesting"}><Volume2 size={14} />{t("enableMic")}</button>}
        </div>
      ) : null}
    </section>
  );
}

function FretboardRound({ exercise, roundIndex, onRound }: { exercise: ExerciseDefinition; roundIndex: number; onRound: (outcome: RoundOutcome) => void }) {
  const { t, language } = useI18n();
  const questions = useMemo(() => buildFretboardQuestions(exercise, language), [exercise, language]);
  const question = questions[roundIndex];
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [active, setActive] = useState<{ string: number; fret: number } | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setAttempts(0);
    setFeedback(null);
    setActive(null);
    setRevealed(false);
  }, [question.id]);

  function handlePress(position: FretPosition) {
    if (revealed) return;
    setActive({ string: position.string, fret: position.fret });
    if (position.midi === question.targetMidi && position.string === question.string) {
      onRound({ correct: true, attempts: attempts + 1 });
      return;
    }
    setAttempts(attempts + 1);
    setFeedback(t("fretboardWrong", { note: noteNameForMidi(position.midi, language) }));
  }

  return (
    <section className="practice-panel panel">
      <div className="practice-panel__header">
        <div><p className="eyebrow">{t("skillFretboard")}</p><h2>{question.prompt}</h2></div>
      </div>
      <p className="practice-instruction">{question.reference ? t("fretboardReferenceHelp") : t("fretboardHelp")}</p>
      <Fretboard
        onPress={handlePress}
        active={active}
        showNoteNames={false}
        reference={question.reference ? { string: question.reference.string, fret: question.reference.fret } : null}
        target={revealed ? { string: question.string, fret: question.fret } : null}
      />
      {feedback && !revealed ? <p className="inline-feedback" role="status">{feedback} {t("triedCount", { count: attempts })}.</p> : null}
      {revealed ? (
        <p className="inline-feedback inline-feedback--answer">
          {t("fretboardAnswerIs", { note: noteNameForMidi(question.targetMidi, language), string: question.string })}
        </p>
      ) : null}
      <div className="practice-footer">
        <span>{t("keyInstructions", { count: attempts })}</span>
        {revealed ? (
          <button className="button button--primary" type="button" onClick={() => onRound({ correct: false, attempts: Math.max(attempts, 1) })}>
            {t("continueLabel")}
          </button>
        ) : (
          <button className="button button--quiet" type="button" onClick={() => setRevealed(true)}>
            {t("fretboardShowAnswer")}
          </button>
        )}
      </div>
    </section>
  );
}

export function noteChoices(): readonly NoteName[] {
  return PITCH_NOTES.map((note) => note.name);
}
