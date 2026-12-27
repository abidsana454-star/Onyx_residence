"use client";

/** Test route — intentionally throws to exercise the error page. */
export default function CrashPage(): never {
  throw new Error("Simulated viewer failure: WebGL context lost while loading masterplan scene.");
}
