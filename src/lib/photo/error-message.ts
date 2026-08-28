/** Stable API error codes mapped to safe, actionable UI copy. */
export function photoErrorMessage(error: string | undefined, fallback: string): string {
  switch (error) {
    case "PHOTO_STORAGE_UNAVAILABLE":
    case "PHOTO_STORAGE_NOT_CONFIGURED":
      return "Photo storage is temporarily unavailable.";
    case "PHOTO_TOO_LARGE":
      return "Choose an image smaller than 10 MB.";
    case "INVALID_PHOTO":
    case "INVALID_IMAGE":
    case "UNSUPPORTED_IMAGE":
    case "MISSING_PHOTO":
      return "That file isn't a supported image.";
    case "UNAUTHENTICATED":
      return "Your session expired. Sign in again.";
    case "PHOTO_PROFILE_WRITE_FAILED":
    case "PHOTO_SAVE_FAILED":
    case "PHOTO_PROFILE_READBACK_FAILED":
    case "PHOTO_READBACK_FAILED":
    case "PHOTO_PROFILE_ROLLBACK_FAILED":
      return "We couldn't save your photo. Your previous photo is still intact.";
    default:
      return fallback;
  }
}
