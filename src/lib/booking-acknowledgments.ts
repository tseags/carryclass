import { isCanonicalClassType } from "@/lib/instructor-catalog";

/** Student-facing copy for the required application-timing acknowledgment at checkout. */
export const APPLICATION_ACK_LABEL =
  "I understand that, unless my issuing authority says otherwise, I must complete all other application steps before this class, and may need to retake training if completed too early.";

/** True when checkout includes a CCW class (Initial, Renewal, or Add a gun). */
export function requiresCcwApplicationAck(classTypes: readonly string[]): boolean {
  return classTypes.some((classType) => isCanonicalClassType(classType));
}
