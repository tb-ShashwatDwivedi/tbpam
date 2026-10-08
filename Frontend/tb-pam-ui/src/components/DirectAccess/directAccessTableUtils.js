export const resolvePageNumber = (arg1, arg2) => {
  const candidate =
    arg2 ??
    (arg1 && typeof arg1 === 'object'
      ? arg1.selected ?? arg1.page ?? arg1.currentPage
      : arg1);
  const parsed = Number.parseInt(candidate, 10);
  if (Number.isFinite(parsed)) return Math.max(0, parsed);
  return 0;
};
