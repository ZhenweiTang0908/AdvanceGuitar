import type { ChordQuality } from "../../types/music";

/** One analysis frame as the chord worklet posts it. */
export interface ChordFrame {
  active: boolean;
  rms: number;
  /** True when the whole analysis window starts at or after the last attack. */
  fresh?: boolean;
  decided?: boolean;
  quality?: ChordQuality | null;
  rootPitchClass?: number | null;
  score?: number;
  margin?: number;
  notes?: readonly { midi: number; strength: number }[];
}

export interface ChordEstimate {
  quality: ChordQuality;
  rootPitchClass: number;
  margin: number;
  score: number;
  notes: readonly number[];
}

/**
 * Turns the worklet's frame stream into one confirmed chord per strum.
 *
 * The unit of judgement is a strum, not a moment: a frame only counts when its
 * whole window sits after the last attack, so the ring of the previous strum can
 * never be graded as the next one. Inside a strum the frames vote, because a
 * decaying chord swings between two readings for a frame or two; the winner is
 * the first quality to reach the required number of votes.
 */
export class ChordFrameTracker {
  private votes = new Map<ChordQuality, { count: number; rootPitchClass: number; margin: number; score: number; notes: readonly number[] }>();
  private answered = false;

  constructor(
    /**
     * Frames a quality needs inside one strum before it is accepted. One is
     * enough because the frame itself already had to clear the analyser's own
     * confidence thresholds and to sit entirely after the attack; requiring a
     * second one only cost the quiet strums a verdict.
     */
    private readonly framesNeeded = 1,
  ) {}

  push(frame: ChordFrame): ChordEstimate | null {
    // Nothing to judge, or a new strum is on its way: start the next strum clean.
    if (!frame.active || !frame.fresh) {
      this.votes.clear();
      this.answered = false;
      return null;
    }

    if (this.answered) return null;
    if (!frame.decided || !frame.quality) return null;

    const existing = this.votes.get(frame.quality);
    if (existing) {
      existing.count += 1;
      existing.margin = Math.max(existing.margin, frame.margin ?? 0);
      existing.score = Math.max(existing.score, frame.score ?? 0);
    } else {
      this.votes.set(frame.quality, {
        count: 1,
        rootPitchClass: frame.rootPitchClass ?? 0,
        margin: frame.margin ?? 0,
        score: frame.score ?? 0,
        notes: (frame.notes ?? []).map((note) => note.midi),
      });
    }

    let winner: ChordQuality | null = null;
    let bestCount = 0;
    for (const [quality, vote] of this.votes) {
      // A tie goes to the higher count first; with equal counts the earlier
      // frame keeps the lead, which favours the louder start of the strum.
      if (vote.count > bestCount) {
        bestCount = vote.count;
        winner = quality;
      }
    }
    if (!winner || bestCount < this.framesNeeded) return null;

    const vote = this.votes.get(winner);
    if (!vote) return null;

    this.votes.clear();
    this.answered = true;
    return {
      quality: winner,
      rootPitchClass: vote.rootPitchClass,
      margin: vote.margin,
      score: vote.score,
      notes: vote.notes,
    };
  }

  /** Called once the estimate has been used, so the readout clears. */
  consume(): void {
    this.votes.clear();
  }

  reset(): void {
    this.votes.clear();
    this.answered = false;
  }
}

/** Convenience for building frames in tests. */
export function activeFrame(
  quality: ChordQuality | null,
  rms = 0.05,
  rootPitchClass = 0,
  margin = 0.3,
  fresh = true,
): ChordFrame {
  return { active: true, rms, fresh, decided: quality !== null, quality, rootPitchClass, margin, score: margin > 0 ? 0.85 : 0 };
}
