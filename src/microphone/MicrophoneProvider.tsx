import { createContext, useContext, type ReactNode } from "react";
import { usePitchCapture, type PitchCaptureResult } from "../hooks/usePitchCapture";

const MicrophoneContext = createContext<PitchCaptureResult | null>(null);

/**
 * One microphone for the whole app. Keeping it above the router means the
 * stream survives navigation, so the tuner, the exercises and the settings
 * page all share the same live signal instead of reopening it every time.
 */
export function MicrophoneProvider({ children }: { children: ReactNode }) {
  const microphone = usePitchCapture();
  return <MicrophoneContext.Provider value={microphone}>{children}</MicrophoneContext.Provider>;
}

export function useMicrophone(): PitchCaptureResult {
  const microphone = useContext(MicrophoneContext);
  if (!microphone) throw new Error("useMicrophone must be used inside MicrophoneProvider");
  return microphone;
}
