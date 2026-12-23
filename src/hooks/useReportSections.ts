import { useCallback, useId, useState } from 'react';

const headingIdOf = (id: string) => `${id}-heading`;

/** Which sections of a report are open, and how the reader gets to one. */
export const useReportSections = (initiallyOpen: string) => {
  const prefix = useId();
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set([`${prefix}-${initiallyOpen}`]),
  );

  const toggle = (id: string) =>
    setOpenIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const sectionProps = (key: string) => {
    const id = `${prefix}-${key}`;
    return {
      id,
      headingId: headingIdOf(id),
      isOpen: openIds.has(id),
      onToggle: () => toggle(id),
    };
  };

  const showSection = useCallback((id: string) => {
    setOpenIds((previous) => new Set(previous).add(id));
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
    document.getElementById(headingIdOf(id))?.focus({ preventScroll: true });
  }, []);

  return { sectionProps, showSection };
};
