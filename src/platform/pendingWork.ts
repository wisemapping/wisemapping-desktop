/** What has to end before a window closes: the changes sent to the API, and the files being written. */
const pending = new Set<Promise<unknown>>();

export const trackWork = <T>(work: Promise<T>): Promise<T> => {
    const settled = work.then(
        () => undefined,
        () => undefined,
    );
    pending.add(settled);
    void settled.then(() => pending.delete(settled));
    return work;
};

/** Resolves once nothing is pending, what is asked for meanwhile included, or after a while. */
export const whenWorkEnds = async (timeoutMs: number): Promise<void> => {
    const end = Date.now() + timeoutMs;
    // What was asked for just now may take a moment to begin.
    await new Promise((resolve) => setTimeout(resolve, 50));
    while (pending.size > 0 && Date.now() < end) {
        await Promise.race([
            Promise.all(pending),
            new Promise((resolve) => setTimeout(resolve, end - Date.now())),
        ]);
    }
};
