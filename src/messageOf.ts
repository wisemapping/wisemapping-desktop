/** What went wrong, from an error of the web app's client (`ErrorInfo`) or from any other. */
export const messageOf = (error: unknown): string => {
    if (typeof error === 'string') return error;
    if (typeof error !== 'object' || error === null) return String(error);
    const { msg, message } = error as { msg?: string; message?: string };
    return msg ?? message ?? '';
};
