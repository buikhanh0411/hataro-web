export const toTitleCase = (value: string): string =>
  value
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
