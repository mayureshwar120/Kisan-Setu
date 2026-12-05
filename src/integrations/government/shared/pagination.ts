export interface PaginatedFetchResult<T> {
  items: T[];
  totalCount?: number;
  hasMore: boolean;
}

export interface PaginationRunnerOptions {
  startPage?: number;
  pageSize?: number;
  maxPages?: number;
  delayBetweenPagesMs?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Iterates paginated external government API calls with a hard maxPages safety cap
 * and optional inter-page rate-limit delay.
 */
export async function collectPaginatedResults<T>(
  fetchPage: (page: number, limit: number) => Promise<PaginatedFetchResult<T>>,
  options: PaginationRunnerOptions = {}
): Promise<{ items: T[]; pagesFetched: number; truncatedByMaxPages: boolean }> {
  const startPage = options.startPage ?? 1;
  const pageSize = Math.min(Math.max(options.pageSize ?? 25, 1), 100);
  const maxPages = Math.min(Math.max(options.maxPages ?? 10, 1), 100);
  const delayMs = options.delayBetweenPagesMs ?? 0;

  const collected: T[] = [];
  let pagesFetched = 0;
  let currentPage = startPage;
  let hasMore = true;

  while (hasMore && pagesFetched < maxPages) {
    if (pagesFetched > 0 && delayMs > 0) {
      await sleep(delayMs);
    }

    const res = await fetchPage(currentPage, pageSize);
    pagesFetched += 1;
    collected.push(...res.items);

    if (!res.hasMore || res.items.length === 0) {
      hasMore = false;
      break;
    }

    if (
      typeof res.totalCount === "number" &&
      collected.length >= res.totalCount
    ) {
      hasMore = false;
      break;
    }

    currentPage += 1;
  }

  return {
    items: collected,
    pagesFetched,
    truncatedByMaxPages: hasMore && pagesFetched >= maxPages,
  };
}
