export function sort<T>(items: T[], getSortPropertyCallback: (item: T) => string | undefined): T[] {
  return items.sort((a, b) => {
    const sortA: string = getSortPropertyCallback(a) ?? '';
    const sortB: string = getSortPropertyCallback(b) ?? '';

    if (sortA === '' && sortB === '') {
      return 0;
    }
    if (sortA === '') {
      return 1;
    }
    if (sortB === '') {
      return -1;
    }
    return sortA.localeCompare(sortB);
  });
}
