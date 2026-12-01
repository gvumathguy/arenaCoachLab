/** Tiny change-notification helper shared by the fake services. */
export class Listeners {
  private fns = new Set<() => void>()
  subscribe(fn: () => void): () => void {
    this.fns.add(fn)
    return () => this.fns.delete(fn)
  }
  notify(): void {
    for (const fn of [...this.fns]) fn()
  }
}
