export const capitalizeFirst = (text: string): string =>
    text.charAt(0).toUpperCase() + text.slice(1);
const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
export const formatDate = (value: string): string => date.format(new Date(value));
