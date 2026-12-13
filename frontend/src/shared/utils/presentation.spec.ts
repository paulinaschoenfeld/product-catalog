import { expect, it } from 'vitest';
import { capitalizeFirst, formatDate } from './presentation';
it('capitalizes only the first character without altering the remaining words', () => {
    expect(capitalizeFirst('country of origin')).toBe('Country of origin');
    expect(capitalizeFirst('eAN Code')).toBe('EAN Code');
    expect(capitalizeFirst('')).toBe('');
});
it('formats modification dates using the table format in the local time zone', () => {
    const value = '2026-01-02T12:34:00Z';
    expect(formatDate(value)).toBe(
        new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
            new Date(value),
        ),
    );
});
