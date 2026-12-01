/** Shown instead of an outward action (paying, email, Discord) the Lab can't do. */
export function NotInLab({ action }: { action: string }) {
  return <p className="not-in-lab" role="status">In the live app this would {action}. Not in the Lab.</p>
}
