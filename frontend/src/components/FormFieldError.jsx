import React from 'react';
import { AlertCircle } from 'lucide-react';

/** Displays an accessible inline validation error message beneath a form field. */
export function FormFieldError({ message, id }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1.5 text-xs sm:text-sm font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5"
    >
      <AlertCircle className="w-4 h-4 flex-shrink-0" />
      <span>{message}</span>
    </p>
  );
}

/** Displays a form-level validation summary banner at the top of a form. */
export function FormErrorBanner({ message }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 p-3.5 text-sm font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800/60"
    >
      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-red-600 dark:text-red-400" />
      <span>{message}</span>
    </div>
  );
}
