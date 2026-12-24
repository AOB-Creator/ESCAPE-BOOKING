/** Error with an HTTP status and a message safe to show to users (Uzbek). */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'error',
  ) {
    super(message);
  }
}

export const notFound = (what = 'Topilmadi') => new ApiError(404, what, 'not_found');
export const badRequest = (msg: string, code = 'bad_request') => new ApiError(400, msg, code);
export const forbidden = (msg = 'Ruxsat yo‘q', code = 'forbidden') => new ApiError(403, msg, code);
export const conflict = (msg: string, code = 'conflict') => new ApiError(409, msg, code);
