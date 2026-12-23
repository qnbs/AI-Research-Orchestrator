import { useCallback, useEffect, useId, useState } from 'react';

const headingIdOf = (id: string) => `${id}-heading`;

/** Which sections of a report are open, and how the reader gets to one. */
export const useReportSections = (initiallyOpen: string) => {
  const prefix = useId();
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set([`${prefix}-${initiallyOpen}`]),
  );
  // A new object for every jump, so jumping to the same section again scrolls again.
  const [jump, setJump] = useState<{ id: string } | null>(null);

  // Scrolls once the section is open and the list is folded, because both move the target.
  useEffect(() => {
    if (!jump) return;
    document.getElementById(jump.id)?.scrollIntoView({ block: 'start' });
    document.getElementById(headingIdOf(jump.id))?.focus({ preventScroll: true });
  }, [jump]);

  const toggle = (id: string) => {
    setJump(null);
    setOpenIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const sectionProps = (key: string) => {
    const id = `${prefix}-${key}`;
    return {
      id,
      headingId: headingIdOf(id),
      isOpen: openIds.has(id),
      /** While a section grows, the page is too short to scroll it into place. */
      opensAtOnce: jump?.id === id,
      onToggle: () => toggle(id),
    };
  };

  const showSection = useCallback((id: string) => {
    setOpenIds((previous) => new Set(previous).add(id));
    setJump({ id });
  }, []);

  return { sectionProps, showSection };
};
