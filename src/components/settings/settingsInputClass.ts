export const settingsInputClass = (hasError: boolean) =>
  `block w-full bg-input-bg border rounded-md shadow-sm py-2 px-3 focus:outline-none focus-visible:ring-2 sm:text-sm ${hasError ? 'border-danger focus-visible:ring-danger' : 'border-border focus-visible:ring-brand-accent'}`;
