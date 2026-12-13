export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requireUser(): Promise<never> {
  throw new HttpError(401, "Not implemented in tests.");
}

export async function requireAdmin(): Promise<never> {
  throw new HttpError(403, "Not implemented in tests.");
}

export async function getCurrentUser() {
  return null;
}
