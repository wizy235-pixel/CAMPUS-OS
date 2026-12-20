import type { Response } from 'express';
import type { ZodError } from 'zod';

export function sendValidationError(response: Response, error: ZodError) {
  response.status(400).json({
    error: 'validation_error',
    details: error.issues.map(({ path, message }) => ({
      field: path.join('.'),
      message,
    })),
  });
}
